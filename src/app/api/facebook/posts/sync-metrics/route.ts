import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getDB, nowIso } from '@/lib/db';
import { BlueskyPoster } from '@/services/social/BlueskyPoster';
import { ThreadsPoster } from '@/services/social/ThreadsPoster';
import { InstagramPoster } from '@/services/social/InstagramPoster';

interface PostSyncRow {
  id: string;
  platform_post_id: string;
  page_id: string;
  access_token: string;
}

function hasValidCronSecret(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get('x-api-secret') === secret;
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request.headers);
    if (!user && !hasValidCronSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = await getDB();
    const cutoff = new Date(
      Date.now() - 30 * 24 * 60 * 60 * 1000
    ).toISOString();

    const { results: posts } = await db
      .prepare(
        `SELECT p.id, p.platform_post_id, p.page_id, fp.access_token
         FROM posts p
         INNER JOIN facebook_pages fp ON fp.page_id = p.page_id
         WHERE p.platform = 'facebook'
           AND p.platform_post_id IS NOT NULL
           AND (p.posted_at >= ? OR p.metrics_synced_at IS NULL)
         ORDER BY p.posted_at DESC
         LIMIT 100`
      )
      .bind(cutoff)
      .all<PostSyncRow>();

    const fbPosts = posts || [];
    let synced = 0;
    const errors: Array<{ postId: string; error: string }> = [];
    const now = nowIso();

    // Process in batches of 5 to stay well within Graph API rate limits
    for (let i = 0; i < fbPosts.length; i += 5) {
      const batch = fbPosts.slice(i, i + 5);
      await Promise.all(
        batch.map(async post => {
          try {
            const [fieldsRes, insightsRes] = await Promise.all([
              fetch(
                `https://graph.facebook.com/v21.0/${post.platform_post_id}?fields=shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)&access_token=${post.access_token}`
              ),
              fetch(
                `https://graph.facebook.com/v21.0/${post.platform_post_id}/insights?metric=post_media_view,post_clicks&access_token=${post.access_token}`
              ),
            ]);

            let impressions = 0;
            let fbClicks = 0;
            let reactions = 0;
            let comments = 0;
            let shares = 0;

            if (fieldsRes.ok) {
              const fields = (await fieldsRes.json()) as {
                shares?: { count?: number };
                reactions?: { summary?: { total_count?: number } };
                comments?: { summary?: { total_count?: number } };
              };
              reactions = fields.reactions?.summary?.total_count ?? 0;
              comments = fields.comments?.summary?.total_count ?? 0;
              shares = fields.shares?.count ?? 0;
            }

            if (insightsRes.ok) {
              const insights = (await insightsRes.json()) as {
                data?: Array<{
                  name: string;
                  period: string;
                  values?: Array<{ value: number }>;
                }>;
              };
              for (const metric of insights.data || []) {
                if (metric.period !== 'lifetime') continue;
                const val = Number(metric.values?.[0]?.value ?? 0);
                if (metric.name === 'post_media_view') impressions = val;
                if (metric.name === 'post_clicks') fbClicks = val;
              }
            } else {
              const errData = (await insightsRes.json().catch(() => ({}))) as {
                error?: { message?: string };
              };
              // Post may have been deleted on Facebook; record error and continue
              if (errData.error?.message) {
                errors.push({
                  postId: post.platform_post_id,
                  error: errData.error.message,
                });
                return;
              }
            }

            await db
              .prepare(
                `UPDATE posts
                 SET impressions = ?, fb_clicks = ?, reactions = ?, comments = ?, shares = ?, metrics_synced_at = ?
                 WHERE id = ?`
              )
              .bind(
                impressions,
                fbClicks,
                reactions,
                comments,
                shares,
                now,
                post.id
              )
              .run();

            synced++;
          } catch (err) {
            errors.push({
              postId: post.platform_post_id,
              error: err instanceof Error ? err.message : 'Sync failed',
            });
          }
        })
      );
    }

    // Also sync Bluesky, Threads, and Instagram post metrics
    const [
      { results: bskyPosts },
      { results: threadsPosts },
      { results: igPosts },
    ] = await Promise.all([
      db
        .prepare(
          `SELECT id, platform_post_id
           FROM posts
           WHERE platform = 'bluesky'
             AND platform_post_id IS NOT NULL
             AND (posted_at >= ? OR metrics_synced_at IS NULL)
           ORDER BY posted_at DESC
           LIMIT 100`
        )
        .bind(cutoff)
        .all<{ id: string; platform_post_id: string }>(),
      db
        .prepare(
          `SELECT id, platform_post_id, account_id
           FROM posts
           WHERE platform = 'threads'
             AND platform_post_id IS NOT NULL
             AND (posted_at >= ? OR metrics_synced_at IS NULL)
           ORDER BY posted_at DESC
           LIMIT 100`
        )
        .bind(cutoff)
        .all<{
          id: string;
          platform_post_id: string;
          account_id: string | null;
        }>(),
      db
        .prepare(
          `SELECT id, platform_post_id, account_id
           FROM posts
           WHERE platform = 'instagram'
             AND platform_post_id IS NOT NULL
             AND (posted_at >= ? OR metrics_synced_at IS NULL)
           ORDER BY posted_at DESC
           LIMIT 100`
        )
        .bind(cutoff)
        .all<{
          id: string;
          platform_post_id: string;
          account_id: string | null;
        }>(),
    ]);

    const bskyResult =
      bskyPosts && bskyPosts.length > 0
        ? await new BlueskyPoster().syncMetrics(bskyPosts)
        : { updated: 0, errors: 0 };

    const threadsResult =
      threadsPosts && threadsPosts.length > 0
        ? await new ThreadsPoster().syncMetrics(threadsPosts)
        : { updated: 0, errors: 0 };

    const igResult =
      igPosts && igPosts.length > 0
        ? await new InstagramPoster().syncMetrics(igPosts)
        : { updated: 0, errors: 0 };

    return NextResponse.json({
      success: true,
      synced: synced + bskyResult.updated + threadsResult.updated + igResult.updated,
      facebook: { synced, total: fbPosts.length, errors },
      instagram: igResult,
      threads: threadsResult,
      bluesky: bskyResult,
    });
  } catch (error) {
    console.error('[SyncMetrics] Error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to sync metrics',
      },
      { status: 500 }
    );
  }
}

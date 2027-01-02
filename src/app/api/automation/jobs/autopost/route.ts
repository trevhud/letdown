import { NextRequest, NextResponse } from 'next/server';
import { getDB, type FacebookPageRow } from '@/lib/db';
import { container } from '@/lib/di-container';
import { FacebookPoster } from '@/services/social/FacebookPoster';
import { FacebookCarouselPoster } from '@/services/social/FacebookCarouselPoster';
import { BlueskyPoster } from '@/services/social/BlueskyPoster';
import { ThreadsPoster } from '@/services/social/ThreadsPoster';
import { InstagramPoster } from '@/services/social/InstagramPoster';
import { getActiveSocialAccounts } from '@/services/social/SocialAccountsConfig';

function verifyApiSecret(request: NextRequest): boolean {
  const apiSecret = request.headers.get('x-api-secret');
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    console.warn('[Autopost] CRON_SECRET not configured');
    return false;
  }
  return apiSecret === expectedSecret;
}

export async function POST(request: NextRequest) {
  try {
    if (!verifyApiSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      batch_size?: number;
      triggered_by?: string;
    };
    const batchSize = body.batch_size ?? 1;

    const db = await getDB();
    const { results: approvedContent } = await db
      .prepare(
        "SELECT id, headline FROM generated_content WHERE status = 'approved' ORDER BY created_at ASC LIMIT ?"
      )
      .bind(batchSize)
      .all<{ id: string; headline: string }>();

    if (!approvedContent || approvedContent.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No approved content to post',
        posted: 0,
      });
    }

    const [
      { results: pages },
      blueskyAccounts,
      threadsAccounts,
      instagramAccounts,
    ] = await Promise.all([
      db
        .prepare(
          `SELECT * FROM facebook_pages
             WHERE status = 'active'
             ORDER BY last_post_at IS NOT NULL, last_post_at ASC
             LIMIT ?`
        )
        .bind(approvedContent.length)
        .all<FacebookPageRow>(),
      getActiveSocialAccounts('bluesky'),
      getActiveSocialAccounts('threads'),
      getActiveSocialAccounts('instagram'),
    ]);

    const hasFb = Boolean(pages && pages.length > 0);
    const hasBsky = blueskyAccounts.length > 0;
    const hasThreads = threadsAccounts.length > 0;
    const hasInstagram = instagramAccounts.length > 0;

    if (!hasFb && !hasBsky && !hasThreads && !hasInstagram) {
      return NextResponse.json({
        success: false,
        message: 'No active social accounts or Facebook pages available',
        posted: 0,
      });
    }

    const fbPoster = container.resolve<FacebookPoster>('FacebookPoster');
    const fbCarouselPoster = container.resolve<FacebookCarouselPoster>(
      'FacebookCarouselPoster'
    );
    const bskyPoster = container.resolve<BlueskyPoster>('BlueskyPoster');
    const threadsPoster = container.resolve<ThreadsPoster>('ThreadsPoster');
    const igPoster = container.resolve<InstagramPoster>('InstagramPoster');

    const settled = await Promise.allSettled(
      approvedContent.map(async (content, index) => {
        const channelResults: Array<{
          platform: string;
          accountName: string;
          success: boolean;
          postUrl?: string;
          error?: string;
        }> = [];

        const tasks: Array<Promise<void>> = [];

        if (hasFb && pages) {
          const assignedPage = pages[index % pages.length];
          // Warmup cohort alternates 50/50 between native 2-slide carousels and 1-tap link posts;
          // link_only cohort stays 100% 1-tap link posts as the control group.
          const useCarousel =
            assignedPage.cohort === 'warmup' &&
            (assignedPage.posts_count ?? 0) % 2 === 0;
          const fbAction = useCarousel
            ? fbCarouselPoster.post({
                contentId: content.id,
                pageId: assignedPage.page_id,
              })
            : fbPoster.post({
                contentId: content.id,
                pageId: assignedPage.page_id,
              });
          tasks.push(
            fbAction
              .then(res => {
                channelResults.push({
                  platform: useCarousel ? 'facebook_carousel' : 'facebook',
                  accountName: assignedPage.page_name,
                  success: res.success,
                  postUrl: res.postUrl,
                  error: res.error,
                });
              })
              .catch(err => {
                channelResults.push({
                  platform: useCarousel ? 'facebook_carousel' : 'facebook',
                  accountName: assignedPage.page_name,
                  success: false,
                  error:
                    err instanceof Error ? err.message : 'Facebook post failed',
                });
              })
          );
        }

        if (hasInstagram) {
          const account = instagramAccounts[index % instagramAccounts.length];
          tasks.push(
            igPoster
              .post({ contentId: content.id, account })
              .then(res => {
                channelResults.push({
                  platform: 'instagram',
                  accountName: account.accountName,
                  success: res.success,
                  postUrl: res.postUrl,
                  error: res.error,
                });
              })
              .catch(err => {
                channelResults.push({
                  platform: 'instagram',
                  accountName: account.accountName,
                  success: false,
                  error:
                    err instanceof Error
                      ? err.message
                      : 'Instagram post failed',
                });
              })
          );
        }

        if (hasBsky) {
          const account = blueskyAccounts[index % blueskyAccounts.length];
          tasks.push(
            bskyPoster
              .post({ contentId: content.id, account })
              .then(res => {
                channelResults.push({
                  platform: 'bluesky',
                  accountName: account.accountName,
                  success: res.success,
                  postUrl: res.postUrl,
                  error: res.error,
                });
              })
              .catch(err => {
                channelResults.push({
                  platform: 'bluesky',
                  accountName: account.accountName,
                  success: false,
                  error:
                    err instanceof Error ? err.message : 'Bluesky post failed',
                });
              })
          );
        }

        if (hasThreads) {
          const account = threadsAccounts[index % threadsAccounts.length];
          tasks.push(
            threadsPoster
              .post({ contentId: content.id, account })
              .then(res => {
                channelResults.push({
                  platform: 'threads',
                  accountName: account.accountName,
                  success: res.success,
                  postUrl: res.postUrl,
                  error: res.error,
                });
              })
              .catch(err => {
                channelResults.push({
                  platform: 'threads',
                  accountName: account.accountName,
                  success: false,
                  error:
                    err instanceof Error ? err.message : 'Threads post failed',
                });
              })
          );
        }

        await Promise.all(tasks);

        const anySucceeded = channelResults.some(r => r.success);
        // If Facebook didn't mark it published (e.g. FB disabled/failed but Bluesky/Threads succeeded), ensure status is published
        if (anySucceeded) {
          await db
            .prepare(
              "UPDATE generated_content SET status = 'published' WHERE id = ? AND status = 'approved'"
            )
            .bind(content.id)
            .run();
        }

        return {
          contentId: content.id,
          headline: content.headline,
          success: anySucceeded,
          channels: channelResults,
        };
      })
    );

    const finalResults = settled.map(r =>
      r.status === 'fulfilled'
        ? r.value
        : { success: false, error: 'Promise rejected' }
    );
    const successCount = finalResults.filter(r => r.success).length;

    return NextResponse.json({
      success: true,
      message: `Posted ${successCount} of ${approvedContent.length} items across active channels`,
      posted: successCount,
      activeChannels: {
        facebook: hasFb ? pages!.length : 0,
        instagram: instagramAccounts.length,
        threads: threadsAccounts.length,
        bluesky: blueskyAccounts.length,
      },
      results: finalResults,
    });
  } catch (error) {
    console.error('[Autopost] Error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to process autopost job',
      },
      { status: 500 }
    );
  }
}

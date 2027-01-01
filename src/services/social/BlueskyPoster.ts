import { getDB, newId, nowIso } from '@/lib/db';
import {
  markSocialAccountPosted,
  slugifyAccountName,
  type SocialAccount,
} from './SocialAccountsConfig';

const BSKY_SERVICE_URL = 'https://bsky.social';
const BSKY_PUBLIC_API_URL = 'https://public.api.bsky.app';
const MAX_BLOB_BYTES = 950 * 1024;
const MAX_POST_GRAPHEMES = 300;
const GET_POSTS_BATCH_SIZE = 25;

interface ContentRecord {
  id: string;
  headline: string;
  slug: string | null;
  image_url: string | null;
  explainer_text: string | null;
  ai_model: string | null;
  prompt_variant: string | null;
}

interface BlueskySession {
  did: string;
  accessJwt: string;
  handle: string;
}

interface BlueskyBlob {
  $type: 'blob';
  ref: { $link: string };
  mimeType: string;
  size: number;
}

export interface BlueskyPostParams {
  contentId: string;
  account: SocialAccount;
}

export interface BlueskyPostResult {
  success: boolean;
  postId?: string;
  postUrl?: string;
  error?: string;
}

export interface BlueskyMetricsRow {
  id: string;
  platform_post_id: string;
}

export class BlueskyPoster {
  async post(params: BlueskyPostParams): Promise<BlueskyPostResult> {
    try {
      const db = await getDB();
      const content = await db
        .prepare(
          `SELECT id, headline, slug, image_url, explainer_text, ai_model, prompt_variant
           FROM generated_content
           WHERE id = ?`
        )
        .bind(params.contentId)
        .first<ContentRecord>();

      if (!content) {
        return { success: false, error: 'Content not found' };
      }

      if (!content.slug) {
        return { success: false, error: 'Content is missing a slug' };
      }

      const identifier = params.account.handle.trim().replace(/^@+/, '');
      const appPassword =
        params.account.credentials.appPassword ||
        params.account.credentials.app_password ||
        params.account.credentials.password;

      if (!identifier || !appPassword) {
        return {
          success: false,
          error: `Missing Bluesky credentials for account ${params.account.accountName}`,
        };
      }

      const utmAccount = slugifyAccountName(params.account.accountName);
      const trackedUrl = this.buildTrackedUrl(content, utmAccount);

      const session = await this.createSession(identifier, appPassword);
      const thumb = content.image_url
        ? await this.tryUploadImageBlob(content.image_url, session.accessJwt)
        : null;

      const postText = this.truncateGraphemes(
        content.headline.trim(),
        MAX_POST_GRAPHEMES
      );
      const shortDescription = this.buildShortDescription(
        content.explainer_text,
        content.headline
      );

      const created = await this.createRecord({
        session,
        text: postText,
        uri: trackedUrl,
        title: content.headline.trim(),
        description: shortDescription,
        thumb,
      });

      const postUrl = this.atUriToWebUrl(
        created.uri,
        session.handle || identifier
      );

      await this.recordPost({
        content,
        account: params.account,
        utmAccount,
        platformPostId: created.uri,
        postUrl,
      });

      await markSocialAccountPosted(params.account.id);

      return {
        success: true,
        postId: created.uri,
        postUrl,
      };
    } catch (error) {
      const err = error as Error;
      console.error('[BlueskyPoster] Posting error:', err);
      return { success: false, error: err.message };
    }
  }

  async syncMetrics(
    postRows: BlueskyMetricsRow[]
  ): Promise<{ updated: number; errors: number }> {
    const validRows = postRows.filter(row => Boolean(row.platform_post_id));
    if (validRows.length === 0) {
      return { updated: 0, errors: 0 };
    }

    const db = await getDB();
    let updated = 0;
    let errors = 0;

    for (let i = 0; i < validRows.length; i += GET_POSTS_BATCH_SIZE) {
      const batch = validRows.slice(i, i + GET_POSTS_BATCH_SIZE);
      try {
        const searchParams = new URLSearchParams();
        for (const row of batch) {
          searchParams.append('uris', row.platform_post_id);
        }

        const response = await fetch(
          `${BSKY_PUBLIC_API_URL}/xrpc/app.bsky.feed.getPosts?${searchParams.toString()}`
        );

        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          console.error(
            `[BlueskyPoster] getPosts failed (${response.status}):`,
            errText
          );
          errors += batch.length;
          continue;
        }

        const data = (await response.json()) as {
          posts?: Array<{
            uri?: string;
            likeCount?: number;
            repostCount?: number;
            quoteCount?: number;
            replyCount?: number;
          }>;
        };

        const byUri = new Map<
          string,
          {
            likeCount: number;
            repostCount: number;
            quoteCount: number;
            replyCount: number;
          }
        >();

        for (const post of data.posts ?? []) {
          if (post.uri) {
            byUri.set(post.uri, {
              likeCount: post.likeCount ?? 0,
              repostCount: post.repostCount ?? 0,
              quoteCount: post.quoteCount ?? 0,
              replyCount: post.replyCount ?? 0,
            });
          }
        }

        const syncedAt = nowIso();
        for (const row of batch) {
          const metrics = byUri.get(row.platform_post_id);
          if (!metrics) {
            errors += 1;
            continue;
          }

          try {
            const reactions = metrics.likeCount;
            const shares = metrics.repostCount + metrics.quoteCount;
            const comments = metrics.replyCount;

            await db
              .prepare(
                `UPDATE posts
                 SET reactions = ?, shares = ?, comments = ?, metrics_synced_at = ?
                 WHERE id = ?`
              )
              .bind(reactions, shares, comments, syncedAt, row.id)
              .run();
            updated += 1;
          } catch (dbErr) {
            console.error(
              `[BlueskyPoster] Failed updating metrics for post ${row.id}:`,
              dbErr
            );
            errors += 1;
          }
        }
      } catch (batchErr) {
        console.error('[BlueskyPoster] Batch syncMetrics error:', batchErr);
        errors += batch.length;
      }
    }

    return { updated, errors };
  }

  private buildTrackedUrl(content: ContentRecord, utmAccount: string): string {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org';
    const url = new URL(`/${content.slug}`, baseUrl);
    url.searchParams.set('utm_source', 'bluesky');
    url.searchParams.set('utm_account', utmAccount);
    url.searchParams.set('utm_model', content.ai_model || 'unknown');
    url.searchParams.set('utm_variant', content.prompt_variant || 'default');
    return url.toString();
  }

  private async createSession(
    identifier: string,
    password: string
  ): Promise<BlueskySession> {
    const response = await fetch(
      `${BSKY_SERVICE_URL}/xrpc/com.atproto.server.createSession`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      }
    );

    const data = (await response.json().catch(() => ({}))) as {
      did?: string;
      accessJwt?: string;
      handle?: string;
      message?: string;
      error?: string;
    };

    if (!response.ok || !data.did || !data.accessJwt) {
      throw new Error(
        data.message ||
          data.error ||
          `Bluesky createSession failed (${response.status})`
      );
    }

    return {
      did: data.did,
      accessJwt: data.accessJwt,
      handle: data.handle || identifier,
    };
  }

  private async tryUploadImageBlob(
    imageUrl: string,
    accessJwt: string
  ): Promise<BlueskyBlob | null> {
    try {
      const baseUrl =
        process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org';
      const resolvedUrl = imageUrl.startsWith('/')
        ? new URL(imageUrl, baseUrl).toString()
        : imageUrl;

      const imageResponse = await fetch(resolvedUrl);
      if (!imageResponse.ok) {
        console.warn(
          `[BlueskyPoster] Could not fetch image (${imageResponse.status}): ${resolvedUrl}`
        );
        return null;
      }

      const contentType =
        imageResponse.headers.get('content-type')?.split(';')[0].trim() ||
        'image/jpeg';
      const buffer = await imageResponse.arrayBuffer();

      if (buffer.byteLength === 0 || buffer.byteLength > MAX_BLOB_BYTES) {
        console.warn(
          `[BlueskyPoster] Skipping image upload (size=${buffer.byteLength} bytes, max=${MAX_BLOB_BYTES})`
        );
        return null;
      }

      const uploadResponse = await fetch(
        `${BSKY_SERVICE_URL}/xrpc/com.atproto.repo.uploadBlob`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessJwt}`,
            'Content-Type': contentType,
          },
          body: buffer,
        }
      );

      if (!uploadResponse.ok) {
        const errText = await uploadResponse.text().catch(() => '');
        console.warn(
          `[BlueskyPoster] uploadBlob failed (${uploadResponse.status}):`,
          errText
        );
        return null;
      }

      const data = (await uploadResponse.json()) as { blob?: BlueskyBlob };
      return data.blob ?? null;
    } catch (error) {
      console.warn(
        '[BlueskyPoster] Image blob upload failed, continuing without thumb:',
        error instanceof Error ? error.message : error
      );
      return null;
    }
  }

  private async createRecord(params: {
    session: BlueskySession;
    text: string;
    uri: string;
    title: string;
    description: string;
    thumb: BlueskyBlob | null;
  }): Promise<{ uri: string; cid: string }> {
    const external: Record<string, unknown> = {
      uri: params.uri,
      title: params.title,
      description: params.description,
    };
    if (params.thumb) {
      external.thumb = params.thumb;
    }

    const response = await fetch(
      `${BSKY_SERVICE_URL}/xrpc/com.atproto.repo.createRecord`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.session.accessJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          repo: params.session.did,
          collection: 'app.bsky.feed.post',
          record: {
            $type: 'app.bsky.feed.post',
            text: params.text,
            createdAt: nowIso(),
            embed: {
              $type: 'app.bsky.embed.external',
              external,
            },
          },
        }),
      }
    );

    const data = (await response.json().catch(() => ({}))) as {
      uri?: string;
      cid?: string;
      message?: string;
      error?: string;
    };

    if (!response.ok || !data.uri) {
      throw new Error(
        data.message ||
          data.error ||
          `Bluesky createRecord failed (${response.status})`
      );
    }

    return { uri: data.uri, cid: data.cid || '' };
  }

  private atUriToWebUrl(atUri: string, handle: string): string {
    const match = atUri.match(/^at:\/\/[^/]+\/app\.bsky\.feed\.post\/([^/]+)$/);
    const cleanHandle = handle.replace(/^@+/, '');
    if (match?.[1]) {
      return `https://bsky.app/profile/${cleanHandle}/post/${match[1]}`;
    }
    return `https://bsky.app/profile/${cleanHandle}`;
  }

  private truncateGraphemes(text: string, maxGraphemes: number): string {
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
      const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
      const graphemes = Array.from(segmenter.segment(text), s => s.segment);
      if (graphemes.length <= maxGraphemes) {
        return text;
      }
      return `${graphemes.slice(0, maxGraphemes - 1).join('')}…`;
    }

    const chars = Array.from(text);
    if (chars.length <= maxGraphemes) {
      return text;
    }
    return `${chars.slice(0, maxGraphemes - 1).join('')}…`;
  }

  private buildShortDescription(
    explainerText: string | null,
    fallbackHeadline: string
  ): string {
    const raw = (explainerText || fallbackHeadline || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (raw.length <= 280) {
      return raw;
    }
    return `${raw.slice(0, 279).trimEnd()}…`;
  }

  private async recordPost(params: {
    content: ContentRecord;
    account: SocialAccount;
    utmAccount: string;
    platformPostId: string;
    postUrl: string;
  }): Promise<void> {
    const db = await getDB();
    const now = nowIso();
    await db
      .prepare(
        `INSERT INTO posts (
           id, content_id, platform, account_id, account_name, post_url,
           platform_post_id, posted_at, status,
           utm_source, utm_account, utm_model, utm_variant, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        newId(),
        params.content.id,
        'bluesky',
        params.account.id,
        params.account.accountName,
        params.postUrl,
        params.platformPostId,
        now,
        'posted',
        'bluesky',
        params.utmAccount,
        params.content.ai_model,
        params.content.prompt_variant,
        now
      )
      .run();
  }
}

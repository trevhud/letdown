import { getDB, newId, nowIso } from '@/lib/db';
import {
  getActiveSocialAccounts,
  markSocialAccountPosted,
  slugifyAccountName,
  type SocialAccount,
} from './SocialAccountsConfig';

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';

interface ContentRecord {
  id: string;
  headline: string;
  slug: string | null;
  ai_model: string | null;
  prompt_variant: string | null;
}

export interface InstagramPostParams {
  contentId: string;
  account: SocialAccount;
}

export interface InstagramPostResult {
  success: boolean;
  postId?: string;
  postUrl?: string;
  error?: string;
}

export interface InstagramMetricsRow {
  id: string;
  platform_post_id: string;
  account_id: string | null;
}

interface InstagramInsightsItem {
  name?: string;
  total_value?: { value?: number };
  values?: Array<{ value?: number }>;
}

export class InstagramPoster {
  async post(params: InstagramPostParams): Promise<InstagramPostResult> {
    try {
      const db = await getDB();
      const content = await db
        .prepare(
          `SELECT id, headline, slug, ai_model, prompt_variant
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

      const userId =
        params.account.credentials.userId || params.account.credentials.user_id;
      const accessToken =
        params.account.credentials.accessToken ||
        params.account.credentials.access_token;

      if (!userId || !accessToken) {
        return {
          success: false,
          error: `Missing Instagram credentials for account ${params.account.accountName}`,
        };
      }

      const baseUrl = (
        process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org'
      ).replace(/\/+$/, '');
      const encodedSlug = encodeURIComponent(content.slug);
      const slide1Url = `${baseUrl}/api/carousel/${encodedSlug}/slide-1`;
      const slide2Url = `${baseUrl}/api/carousel/${encodedSlug}/slide-2`;

      // Step 1: Create 2 carousel item containers in parallel
      const [child1Id, child2Id] = await Promise.all([
        this.createCarouselItemContainer({
          userId,
          accessToken,
          imageUrl: slide1Url,
        }),
        this.createCarouselItemContainer({
          userId,
          accessToken,
          imageUrl: slide2Url,
        }),
      ]);

      // Step 2: Create parent carousel container
      const caption = `${content.headline.trim()}\n\nSwipe to see what's actually true →\n\nFull fact-check & sources at let-down.org/${content.slug}\n\n#medialiteracy #factcheck #news`;
      const carouselId = await this.createCarouselContainer({
        userId,
        accessToken,
        childrenIds: [child1Id, child2Id],
        caption,
      });

      // Step 3: Publish carousel container
      const mediaId = await this.publishCarouselContainer({
        userId,
        accessToken,
        creationId: carouselId,
      });

      // Step 4: Fetch permalink with fallback
      const postUrl = await this.fetchPermalink(
        mediaId,
        accessToken,
        params.account.handle
      );

      // Step 5: Record post in D1
      const utmAccount = slugifyAccountName(params.account.accountName);
      await this.recordPost({
        content,
        account: params.account,
        utmAccount,
        platformPostId: mediaId,
        postUrl,
      });

      // Step 6: Update social_accounts stats
      await markSocialAccountPosted(params.account.id);

      return {
        success: true,
        postId: mediaId,
        postUrl,
      };
    } catch (error) {
      const err = error as Error;
      console.error('[InstagramPoster] Posting error:', err);
      return { success: false, error: err.message };
    }
  }

  async syncMetrics(
    postRows: InstagramMetricsRow[]
  ): Promise<{ updated: number; errors: number }> {
    const validRows = postRows.filter(row => Boolean(row.platform_post_id));
    if (validRows.length === 0) {
      return { updated: 0, errors: 0 };
    }

    const accounts = await getActiveSocialAccounts('instagram');
    const tokenByAccountId = new Map<string, string>();
    for (const account of accounts) {
      const token =
        account.credentials.accessToken || account.credentials.access_token;
      if (token) {
        tokenByAccountId.set(account.id, token);
      }
    }

    const db = await getDB();
    let updated = 0;
    let errors = 0;

    for (const row of validRows) {
      const token = row.account_id
        ? tokenByAccountId.get(row.account_id)
        : undefined;

      if (!token) {
        console.warn(
          `[InstagramPoster] No active access token found for post ${row.id} (account_id=${row.account_id})`
        );
        errors += 1;
        continue;
      }

      try {
        const metrics = await this.fetchPostMetrics(row.platform_post_id, token);
        if (!metrics) {
          errors += 1;
          continue;
        }

        const impressions = metrics.reach;
        const reactions = metrics.likes + metrics.saved;
        const comments = metrics.comments;
        const shares = metrics.shares;

        await db
          .prepare(
            `UPDATE posts
             SET impressions = ?, reactions = ?, comments = ?, shares = ?, metrics_synced_at = ?
             WHERE id = ?`
          )
          .bind(impressions, reactions, comments, shares, nowIso(), row.id)
          .run();

        updated += 1;
      } catch (error) {
        console.error(
          `[InstagramPoster] Failed syncing metrics for post ${row.id}:`,
          error
        );
        errors += 1;
      }
    }

    return { updated, errors };
  }

  private async createCarouselItemContainer(params: {
    userId: string;
    accessToken: string;
    imageUrl: string;
  }): Promise<string> {
    const body = new URLSearchParams({
      image_url: params.imageUrl,
      is_carousel_item: 'true',
      access_token: params.accessToken,
    });

    const response = await fetch(
      `${GRAPH_API_BASE}/${encodeURIComponent(params.userId)}/media`,
      {
        method: 'POST',
        body,
      }
    );

    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };

    if (!response.ok || !data.id) {
      throw new Error(
        data.error?.message ||
          `Instagram carousel item creation failed (${response.status})`
      );
    }

    return data.id;
  }

  private async createCarouselContainer(params: {
    userId: string;
    accessToken: string;
    childrenIds: string[];
    caption: string;
  }): Promise<string> {
    const body = new URLSearchParams({
      media_type: 'CAROUSEL',
      children: params.childrenIds.join(','),
      caption: params.caption,
      access_token: params.accessToken,
    });

    const response = await fetch(
      `${GRAPH_API_BASE}/${encodeURIComponent(params.userId)}/media`,
      {
        method: 'POST',
        body,
      }
    );

    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };

    if (!response.ok || !data.id) {
      throw new Error(
        data.error?.message ||
          `Instagram carousel container creation failed (${response.status})`
      );
    }

    return data.id;
  }

  private async publishCarouselContainer(params: {
    userId: string;
    accessToken: string;
    creationId: string;
  }): Promise<string> {
    const maxRetries = 2;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const body = new URLSearchParams({
        creation_id: params.creationId,
        access_token: params.accessToken,
      });

      const response = await fetch(
        `${GRAPH_API_BASE}/${encodeURIComponent(params.userId)}/media_publish`,
        {
          method: 'POST',
          body,
        }
      );

      const data = (await response.json().catch(() => ({}))) as {
        id?: string;
        error?: { code?: number; is_transient?: boolean; message?: string };
      };

      if (response.ok && data.id) {
        return data.id;
      }

      const isContainerNotReady =
        data.error?.code === 9007 || data.error?.is_transient === true;
      if (isContainerNotReady && attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        continue;
      }

      throw new Error(
        data.error?.message ||
          `Instagram carousel publish failed (${response.status})`
      );
    }

    throw new Error('Instagram carousel publish failed after retries');
  }

  private async fetchPermalink(
    mediaId: string,
    accessToken: string,
    handle: string
  ): Promise<string> {
    const cleanHandle = handle.trim().replace(/^@+/, '');
    const fallbackUrl = `https://www.instagram.com/${cleanHandle}/`;

    try {
      const response = await fetch(
        `${GRAPH_API_BASE}/${encodeURIComponent(
          mediaId
        )}?fields=permalink&access_token=${encodeURIComponent(accessToken)}`
      );

      if (!response.ok) {
        return fallbackUrl;
      }

      const data = (await response.json().catch(() => ({}))) as {
        permalink?: string;
      };
      return data.permalink || fallbackUrl;
    } catch (error) {
      console.warn(
        `[InstagramPoster] Failed to fetch permalink for ${mediaId}, using fallback:`,
        error instanceof Error ? error.message : error
      );
      return fallbackUrl;
    }
  }

  private async fetchPostMetrics(
    mediaId: string,
    accessToken: string
  ): Promise<{
    reach: number;
    likes: number;
    comments: number;
    shares: number;
    saved: number;
  } | null> {
    const insightsUrl = `${GRAPH_API_BASE}/${encodeURIComponent(
      mediaId
    )}/insights?metric=reach,likes,comments,shares,saved&access_token=${encodeURIComponent(
      accessToken
    )}`;

    const response = await fetch(insightsUrl);
    const data = (await response.json().catch(() => ({}))) as {
      data?: InstagramInsightsItem[];
      error?: { message?: string };
    };

    if (response.ok && !data.error) {
      return this.parseInsights(data.data ?? []);
    }

    // Fallback for very new posts where /insights returns 400
    if (response.status === 400) {
      const fallbackUrl = `${GRAPH_API_BASE}/${encodeURIComponent(
        mediaId
      )}?fields=like_count,comments_count&access_token=${encodeURIComponent(
        accessToken
      )}`;
      const fallbackRes = await fetch(fallbackUrl);
      const fallbackData = (await fallbackRes.json().catch(() => ({}))) as {
        like_count?: number;
        comments_count?: number;
        error?: { message?: string };
      };

      if (fallbackRes.ok && !fallbackData.error) {
        return {
          reach: 0,
          likes:
            typeof fallbackData.like_count === 'number' &&
            Number.isFinite(fallbackData.like_count)
              ? fallbackData.like_count
              : 0,
          comments:
            typeof fallbackData.comments_count === 'number' &&
            Number.isFinite(fallbackData.comments_count)
              ? fallbackData.comments_count
              : 0,
          shares: 0,
          saved: 0,
        };
      }

      console.error(
        `[InstagramPoster] Fallback fields API error for post ${mediaId}:`,
        fallbackData.error?.message || fallbackRes.status
      );
      return null;
    }

    console.error(
      `[InstagramPoster] Insights API error for post ${mediaId}:`,
      data.error?.message || response.status
    );
    return null;
  }

  private parseInsights(items: InstagramInsightsItem[]): {
    reach: number;
    likes: number;
    comments: number;
    shares: number;
    saved: number;
  } {
    const metrics = {
      reach: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      saved: 0,
    };

    for (const item of items) {
      const value = item.total_value?.value ?? item.values?.[0]?.value ?? 0;
      const numeric =
        typeof value === 'number' && Number.isFinite(value) ? value : 0;

      switch (item.name) {
        case 'reach':
          metrics.reach = numeric;
          break;
        case 'likes':
          metrics.likes = numeric;
          break;
        case 'comments':
          metrics.comments = numeric;
          break;
        case 'shares':
          metrics.shares = numeric;
          break;
        case 'saved':
          metrics.saved = numeric;
          break;
      }
    }

    return metrics;
  }

  private async recordPost(params: {
    content: ContentRecord;
    account: SocialAccount;
    utmAccount: string;
    platformPostId: string;
    postUrl: string;
  }): Promise<void> {
    const db = await getDB();
    const id = newId();
    const now = nowIso();

    try {
      await db
        .prepare(
          `INSERT INTO posts (
             id, content_id, platform, post_format, account_id, account_name,
             platform_post_id, post_url, status,
             utm_source, utm_account, utm_model, utm_variant,
             posted_at, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          params.content.id,
          'instagram',
          'carousel',
          params.account.id,
          params.account.accountName,
          params.platformPostId,
          params.postUrl,
          'posted',
          'instagram',
          params.utmAccount,
          params.content.ai_model,
          params.content.prompt_variant,
          now,
          now
        )
        .run();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('post_format')) {
        throw error;
      }

      console.warn(
        '[InstagramPoster] post_format column not yet migrated, inserting without it'
      );
      await db
        .prepare(
          `INSERT INTO posts (
             id, content_id, platform, account_id, account_name,
             platform_post_id, post_url, status,
             utm_source, utm_account, utm_model, utm_variant,
             posted_at, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          params.content.id,
          'instagram',
          params.account.id,
          params.account.accountName,
          params.platformPostId,
          params.postUrl,
          'posted',
          'instagram',
          params.utmAccount,
          params.content.ai_model,
          params.content.prompt_variant,
          now,
          now
        )
        .run();
    }
  }
}

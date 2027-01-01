import { getDB, newId, nowIso } from '@/lib/db';
import {
  getActiveSocialAccounts,
  markSocialAccountPosted,
  slugifyAccountName,
  type SocialAccount,
} from './SocialAccountsConfig';

const THREADS_API_BASE = 'https://graph.threads.net/v1.0';
const MAX_THREADS_TEXT_LENGTH = 500;

interface ContentRecord {
  id: string;
  headline: string;
  slug: string | null;
  image_url: string | null;
  explainer_text: string | null;
  ai_model: string | null;
  prompt_variant: string | null;
}

export interface ThreadsPostParams {
  contentId: string;
  account: SocialAccount;
}

export interface ThreadsPostResult {
  success: boolean;
  postId?: string;
  postUrl?: string;
  error?: string;
}

export interface ThreadsMetricsRow {
  id: string;
  platform_post_id: string;
  account_id: string | null;
}

interface ThreadsInsightsItem {
  name?: string;
  total_value?: { value?: number };
  values?: Array<{ value?: number }>;
}

export class ThreadsPoster {
  async post(params: ThreadsPostParams): Promise<ThreadsPostResult> {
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

      const userId =
        params.account.credentials.userId || params.account.credentials.user_id;
      const accessToken =
        params.account.credentials.accessToken ||
        params.account.credentials.access_token;

      if (!userId || !accessToken) {
        return {
          success: false,
          error: `Missing Threads credentials for account ${params.account.accountName}`,
        };
      }

      const utmAccount = slugifyAccountName(params.account.accountName);
      const trackedUrl = this.buildTrackedUrl(content, utmAccount);
      const text = this.truncateText(
        content.headline.trim(),
        MAX_THREADS_TEXT_LENGTH
      );

      // Step 1: Create media container
      const containerId = await this.createContainer({
        userId,
        accessToken,
        text,
        linkAttachment: trackedUrl,
      });

      // Step 2: Publish container
      const mediaId = await this.publishContainer({
        userId,
        accessToken,
        containerId,
      });

      // Step 3: Fetch permalink with fallback
      const postUrl = await this.fetchPermalink(
        mediaId,
        accessToken,
        params.account.handle
      );

      await this.recordPost({
        content,
        account: params.account,
        utmAccount,
        platformPostId: mediaId,
        postUrl,
      });

      await markSocialAccountPosted(params.account.id);

      return {
        success: true,
        postId: mediaId,
        postUrl,
      };
    } catch (error) {
      const err = error as Error;
      console.error('[ThreadsPoster] Posting error:', err);
      return { success: false, error: err.message };
    }
  }

  async syncMetrics(
    postRows: ThreadsMetricsRow[]
  ): Promise<{ updated: number; errors: number }> {
    const validRows = postRows.filter(row => Boolean(row.platform_post_id));
    if (validRows.length === 0) {
      return { updated: 0, errors: 0 };
    }

    const accounts = await getActiveSocialAccounts('threads');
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
          `[ThreadsPoster] No active access token found for post ${row.id} (account_id=${row.account_id})`
        );
        errors += 1;
        continue;
      }

      try {
        const insightsUrl = `${THREADS_API_BASE}/${encodeURIComponent(
          row.platform_post_id
        )}/insights?metric=views,likes,replies,reposts,quotes&access_token=${encodeURIComponent(
          token
        )}`;

        const response = await fetch(insightsUrl);
        const data = (await response.json().catch(() => ({}))) as {
          data?: ThreadsInsightsItem[];
          error?: { message?: string };
        };

        if (!response.ok || data.error) {
          console.error(
            `[ThreadsPoster] Insights API error for post ${row.platform_post_id}:`,
            data.error?.message || response.status
          );
          errors += 1;
          continue;
        }

        const metrics = this.parseInsights(data.data ?? []);
        const impressions = metrics.views;
        const reactions = metrics.likes;
        const comments = metrics.replies;
        const shares = metrics.reposts + metrics.quotes;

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
          `[ThreadsPoster] Failed syncing metrics for post ${row.id}:`,
          error
        );
        errors += 1;
      }
    }

    return { updated, errors };
  }

  private buildTrackedUrl(content: ContentRecord, utmAccount: string): string {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org';
    const url = new URL(`/${content.slug}`, baseUrl);
    url.searchParams.set('utm_source', 'threads');
    url.searchParams.set('utm_account', utmAccount);
    url.searchParams.set('utm_model', content.ai_model || 'unknown');
    url.searchParams.set('utm_variant', content.prompt_variant || 'default');
    return url.toString();
  }

  private async createContainer(params: {
    userId: string;
    accessToken: string;
    text: string;
    linkAttachment: string;
  }): Promise<string> {
    const body = new URLSearchParams({
      media_type: 'TEXT',
      text: params.text,
      link_attachment: params.linkAttachment,
      access_token: params.accessToken,
    });

    const response = await fetch(
      `${THREADS_API_BASE}/${encodeURIComponent(params.userId)}/threads`,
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
          `Threads container creation failed (${response.status})`
      );
    }

    return data.id;
  }

  private async publishContainer(params: {
    userId: string;
    accessToken: string;
    containerId: string;
  }): Promise<string> {
    const body = new URLSearchParams({
      creation_id: params.containerId,
      access_token: params.accessToken,
    });

    const response = await fetch(
      `${THREADS_API_BASE}/${encodeURIComponent(params.userId)}/threads_publish`,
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
        data.error?.message || `Threads publish failed (${response.status})`
      );
    }

    return data.id;
  }

  private async fetchPermalink(
    mediaId: string,
    accessToken: string,
    handle: string
  ): Promise<string> {
    const cleanHandle = handle.trim().replace(/^@+/, '');
    const fallbackUrl = `https://www.threads.net/@${cleanHandle}`;

    try {
      const response = await fetch(
        `${THREADS_API_BASE}/${encodeURIComponent(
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
        `[ThreadsPoster] Failed to fetch permalink for ${mediaId}, using fallback:`,
        error instanceof Error ? error.message : error
      );
      return fallbackUrl;
    }
  }

  private parseInsights(items: ThreadsInsightsItem[]): {
    views: number;
    likes: number;
    replies: number;
    reposts: number;
    quotes: number;
  } {
    const metrics = {
      views: 0,
      likes: 0,
      replies: 0,
      reposts: 0,
      quotes: 0,
    };

    for (const item of items) {
      const value =
        item.total_value?.value ?? item.values?.[0]?.value ?? 0;
      const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 0;

      switch (item.name) {
        case 'views':
          metrics.views = numeric;
          break;
        case 'likes':
          metrics.likes = numeric;
          break;
        case 'replies':
          metrics.replies = numeric;
          break;
        case 'reposts':
          metrics.reposts = numeric;
          break;
        case 'quotes':
          metrics.quotes = numeric;
          break;
      }
    }

    return metrics;
  }

  private truncateText(text: string, maxLength: number): string {
    if (text.length <= maxLength) {
      return text;
    }
    return `${text.slice(0, maxLength - 1).trimEnd()}…`;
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
        'threads',
        params.account.id,
        params.account.accountName,
        params.postUrl,
        params.platformPostId,
        now,
        'posted',
        'threads',
        params.utmAccount,
        params.content.ai_model,
        params.content.prompt_variant,
        now
      )
      .run();
  }
}

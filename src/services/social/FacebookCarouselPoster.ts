import { getDB, newId, nowIso } from '@/lib/db';
import { slugifyAccountName } from './SocialAccountsConfig';

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';

interface ContentRecord {
  id: string;
  headline: string;
  slug: string | null;
  ai_model: string | null;
  prompt_variant: string | null;
}

interface FacebookPageRecord {
  page_id: string;
  page_name: string;
  access_token: string;
  token_expires_at: string | null;
}

export interface FacebookCarouselPostParams {
  contentId: string;
  pageId: string;
}

export interface FacebookCarouselPostResult {
  success: boolean;
  postId?: string;
  postUrl?: string;
  error?: string;
}

export class FacebookCarouselPoster {
  async post(
    params: FacebookCarouselPostParams
  ): Promise<FacebookCarouselPostResult> {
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

      const page = await db
        .prepare(
          `SELECT page_id, page_name, access_token, token_expires_at
           FROM facebook_pages
           WHERE page_id = ? AND status = 'active'`
        )
        .bind(params.pageId)
        .first<FacebookPageRecord>();

      if (!page) {
        return {
          success: false,
          error: `Facebook page not found or inactive: ${params.pageId}`,
        };
      }

      if (
        page.token_expires_at &&
        new Date(page.token_expires_at) < new Date()
      ) {
        return {
          success: false,
          error: `Token expired for page ${page.page_name}`,
        };
      }

      const baseUrl = (
        process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org'
      ).replace(/\/+$/, '');
      const encodedSlug = encodeURIComponent(content.slug);
      const slide1Url = `${baseUrl}/api/carousel/${encodedSlug}/slide-1`;
      const slide2Url = `${baseUrl}/api/carousel/${encodedSlug}/slide-2`;

      // Step 1: Upload both slides unpublished in parallel
      const [photo1Id, photo2Id] = await Promise.all([
        this.uploadUnpublishedPhoto({
          pageId: page.page_id,
          accessToken: page.access_token,
          imageUrl: slide1Url,
        }),
        this.uploadUnpublishedPhoto({
          pageId: page.page_id,
          accessToken: page.access_token,
          imageUrl: slide2Url,
        }),
      ]);

      // Step 2: Publish multi-photo carousel with no outbound URL in caption
      const message = `${content.headline.trim()}\n\nSwipe right to see the full breakdown →`;
      const fbPostId = await this.publishCarouselFeedPost({
        pageId: page.page_id,
        accessToken: page.access_token,
        message,
        photoIds: [photo1Id, photo2Id],
      });

      const postUrl = `https://www.facebook.com/${fbPostId}`;
      const now = nowIso();

      // Step 3: Record post in D1 (safely handling post_format column)
      await this.recordPost({
        content,
        page,
        platformPostId: fbPostId,
        postUrl,
        now,
      });

      // Step 4: Update facebook_pages stats and mark content published
      await db
        .prepare(
          `UPDATE facebook_pages
           SET posts_count = COALESCE(posts_count, 0) + 1,
               last_post_at = ?
           WHERE page_id = ?`
        )
        .bind(now, page.page_id)
        .run();

      await db
        .prepare(`UPDATE generated_content SET status = 'published' WHERE id = ?`)
        .bind(content.id)
        .run();

      return {
        success: true,
        postId: fbPostId,
        postUrl,
      };
    } catch (error) {
      const err = error as Error;
      console.error('[FacebookCarouselPoster] Posting error:', err);
      return { success: false, error: err.message };
    }
  }

  private async uploadUnpublishedPhoto(params: {
    pageId: string;
    accessToken: string;
    imageUrl: string;
  }): Promise<string> {
    const response = await fetch(
      `${GRAPH_API_BASE}/${encodeURIComponent(params.pageId)}/photos`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: params.imageUrl,
          published: false,
          access_token: params.accessToken,
        }),
      }
    );

    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };

    if (!response.ok || !data.id) {
      throw new Error(
        data.error?.message ||
          `Facebook photo upload failed (${response.status})`
      );
    }

    return data.id;
  }

  private async publishCarouselFeedPost(params: {
    pageId: string;
    accessToken: string;
    message: string;
    photoIds: string[];
  }): Promise<string> {
    const response = await fetch(
      `${GRAPH_API_BASE}/${encodeURIComponent(params.pageId)}/feed`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: params.message,
          attached_media: params.photoIds.map(id => ({ media_fbid: id })),
          access_token: params.accessToken,
        }),
      }
    );

    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };

    if (!response.ok || !data.id) {
      throw new Error(
        data.error?.message ||
          `Facebook carousel publish failed (${response.status})`
      );
    }

    return data.id;
  }

  private async recordPost(params: {
    content: ContentRecord;
    page: FacebookPageRecord;
    platformPostId: string;
    postUrl: string;
    now: string;
  }): Promise<void> {
    const db = await getDB();
    const id = newId();
    const utmAccount = slugifyAccountName(params.page.page_name);

    try {
      await db
        .prepare(
          `INSERT INTO posts (
             id, content_id, platform, account_id, account_name, page_id,
             platform_post_id, post_url, status,
             utm_source, utm_account, utm_model, utm_variant,
             post_format, posted_at, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          params.content.id,
          'facebook',
          params.page.page_id,
          params.page.page_name,
          params.page.page_id,
          params.platformPostId,
          params.postUrl,
          'posted',
          'facebook',
          utmAccount,
          params.content.ai_model,
          params.content.prompt_variant,
          'carousel',
          params.now,
          params.now
        )
        .run();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('post_format')) {
        throw error;
      }

      console.warn(
        '[FacebookCarouselPoster] post_format column not yet migrated, inserting without it'
      );
      await db
        .prepare(
          `INSERT INTO posts (
             id, content_id, platform, account_id, account_name, page_id,
             platform_post_id, post_url, status,
             utm_source, utm_account, utm_model, utm_variant,
             posted_at, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          params.content.id,
          'facebook',
          params.page.page_id,
          params.page.page_name,
          params.page.page_id,
          params.platformPostId,
          params.postUrl,
          'posted',
          'facebook',
          utmAccount,
          params.content.ai_model,
          params.content.prompt_variant,
          params.now,
          params.now
        )
        .run();
    }
  }
}

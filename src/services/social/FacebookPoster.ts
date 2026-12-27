import { injectable, inject } from 'tsyringe';
import {
  getDB,
  hydrateContent,
  newId,
  nowIso,
  type FacebookPageRow,
  type GeneratedContentRow,
} from '@/lib/db';
import { FacebookPageSyncService } from '@/services/facebook/FacebookPageSyncService';

export interface PostToFacebookParams {
  contentId: string;
  pageId?: string;
}

export interface PostToFacebookResult {
  success: boolean;
  postUrl?: string;
  platformPostId?: string;
  error?: string;
}

@injectable()
export class FacebookPoster {
  constructor(
    @inject('FacebookPageSyncService')
    private syncService: FacebookPageSyncService
  ) {}

  async post(params: PostToFacebookParams): Promise<PostToFacebookResult> {
    try {
      const db = await getDB();
      const rawContent = await db
        .prepare('SELECT * FROM generated_content WHERE id = ?')
        .bind(params.contentId)
        .first<Record<string, unknown>>();
      const content = hydrateContent(rawContent);

      if (!content) {
        return { success: false, error: 'Content not found' };
      }

      const page = params.pageId
        ? await this.getPageById(params.pageId)
        : await this.getNextAvailablePage(
            content.sentiment === 'left' || content.sentiment === 'right'
              ? content.sentiment
              : null
          );

      if (!page) {
        const sentimentMsg = content.sentiment
          ? ` with sentiment '${content.sentiment}'`
          : '';
        return {
          success: false,
          error: `No available Facebook pages${sentimentMsg}`,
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

      const landingPageUrl = this.buildLandingPageUrl(content, page);

      // Publish content BEFORE posting so Facebook can scrape OG metadata
      await db
        .prepare('UPDATE generated_content SET status = ? WHERE id = ?')
        .bind('published', content.id)
        .run();

      const fbResult = await this.postToFacebookAPI({
        pageAccessToken: page.access_token,
        message: content.headline,
        link: landingPageUrl,
        imageUrl: content.image_url,
      });

      if (!fbResult.success) {
        await db
          .prepare('UPDATE generated_content SET status = ? WHERE id = ?')
          .bind('approved', content.id)
          .run();
        return { success: false, error: fbResult.error };
      }

      const verified = await this.verifyPost(
        fbResult.postId!,
        page.access_token
      );

      if (!verified) {
        console.error(
          '[FacebookPoster] Post verification failed:',
          fbResult.postId
        );
        await this.recordPost({
          content,
          page,
          platformPostId: fbResult.postId!,
          postUrl: fbResult.postUrl!,
          verified: false,
        });
        return {
          success: false,
          error:
            'Post verification failed - post may not be visible on Facebook',
        };
      }

      await this.recordPost({
        content,
        page,
        platformPostId: fbResult.postId!,
        postUrl: fbResult.postUrl!,
        verified: true,
      });

      await this.syncService.syncSinglePage(page.page_id).catch(err => {
        console.error(
          '[FacebookPoster] Failed to sync page stats after posting:',
          err
        );
      });

      return {
        success: true,
        postUrl: fbResult.postUrl,
        platformPostId: fbResult.postId,
      };
    } catch (error) {
      const err = error as Error;
      console.error('Facebook posting error:', err);
      return { success: false, error: err.message };
    }
  }

  private async getPageById(pageId: string): Promise<FacebookPageRow | null> {
    const db = await getDB();
    return db
      .prepare(
        "SELECT * FROM facebook_pages WHERE page_id = ? AND status = 'active'"
      )
      .bind(pageId)
      .first<FacebookPageRow>();
  }

  private async getNextAvailablePage(
    sentimentBias?: 'left' | 'right' | null
  ): Promise<FacebookPageRow | null> {
    const db = await getDB();
    const page = sentimentBias
      ? await db
          .prepare(
            `SELECT * FROM facebook_pages
             WHERE status = 'active' AND sentiment_bias = ?
             ORDER BY last_post_at IS NOT NULL, last_post_at ASC
             LIMIT 1`
          )
          .bind(sentimentBias)
          .first<FacebookPageRow>()
      : await db
          .prepare(
            `SELECT * FROM facebook_pages
             WHERE status = 'active'
             ORDER BY last_post_at IS NOT NULL, last_post_at ASC
             LIMIT 1`
          )
          .first<FacebookPageRow>();

    if (!page) {
      console.error(
        sentimentBias
          ? `[FacebookPoster] No active pages found with sentiment_bias='${sentimentBias}'`
          : '[FacebookPoster] No active pages found'
      );
    }
    return page;
  }

  private buildLandingPageUrl(
    content: GeneratedContentRow,
    page: FacebookPageRow
  ): string {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org';
    const url = new URL(`/${content.slug}`, baseUrl);
    url.searchParams.set('utm_source', 'facebook');
    url.searchParams.set('utm_account', page.page_name);
    url.searchParams.set('utm_model', content.ai_model || 'unknown');
    url.searchParams.set('utm_variant', content.prompt_variant || 'default');
    return url.toString();
  }

  private async postToFacebookAPI(params: {
    pageAccessToken: string;
    message: string;
    link: string;
    imageUrl?: string | null;
  }): Promise<{
    success: boolean;
    postId?: string;
    postUrl?: string;
    error?: string;
  }> {
    const maxRetries = 3;
    const baseDelay = 2000;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const apiUrl = `https://graph.facebook.com/v21.0/me/feed`;
        const formParams = new URLSearchParams({
          message: params.message,
          link: params.link,
          access_token: params.pageAccessToken,
        });

        const response = await fetch(apiUrl, {
          method: 'POST',
          body: formParams,
        });
        const data = (await response.json()) as {
          id?: string;
          error?: { is_transient?: boolean; code?: number; message?: string };
        };

        if (!response.ok) {
          console.error('Facebook API error:', data);
          const isTransient =
            data.error?.is_transient === true || data.error?.code === 2;
          if (isTransient && attempt < maxRetries) {
            const delay = baseDelay * Math.pow(2, attempt);
            await new Promise(resolve => setTimeout(resolve, delay));
            continue;
          }
          return {
            success: false,
            error: data.error?.message || 'Facebook API error',
          };
        }

        const postId = data.id!;
        const postUrl = `https://www.facebook.com/${postId}`;
        return { success: true, postId, postUrl };
      } catch (error) {
        const err = error as Error;
        if (attempt < maxRetries) {
          const delay = baseDelay * Math.pow(2, attempt);
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
        return { success: false, error: err.message };
      }
    }

    return { success: false, error: 'Max retries exceeded' };
  }

  private async verifyPost(
    postId: string,
    accessToken: string
  ): Promise<boolean> {
    try {
      await new Promise(resolve => setTimeout(resolve, 3000));
      const apiUrl = `https://graph.facebook.com/v21.0/${postId}?fields=id,created_time,message&access_token=${accessToken}`;
      const response = await fetch(apiUrl);
      const data = (await response.json()) as {
        id?: string;
        created_time?: string;
        error?: unknown;
      };
      if (!response.ok || data.error) {
        console.error('[FacebookPoster] Verification API error:', data);
        return false;
      }
      return !!(data.id && data.created_time);
    } catch (error) {
      console.error('[FacebookPoster] Verification failed:', error);
      return false;
    }
  }

  private async recordPost(params: {
    content: GeneratedContentRow;
    page: FacebookPageRow;
    platformPostId: string;
    postUrl: string;
    verified: boolean;
  }): Promise<void> {
    const db = await getDB();
    const now = nowIso();
    await db
      .prepare(
        `INSERT INTO posts (
           id, content_id, platform, account_id, account_name, post_url,
           platform_post_id, page_id, posted_at, status,
           utm_source, utm_account, utm_model, utm_variant, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        newId(),
        params.content.id,
        'facebook',
        params.page.id,
        params.page.page_name,
        params.postUrl,
        params.platformPostId,
        params.page.page_id,
        now,
        params.verified ? 'posted' : 'failed',
        'facebook',
        params.page.page_name,
        params.content.ai_model,
        params.content.prompt_variant,
        now
      )
      .run();
  }
}

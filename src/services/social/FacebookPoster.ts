import { injectable, inject } from 'tsyringe';
import { supabaseAdmin } from '@/lib/supabase';
import { Database } from '@/../supabase/types';
import { FacebookPageSyncService } from '@/services/facebook/FacebookPageSyncService';

type FacebookPage = Database['public']['Tables']['facebook_pages']['Row'];
type Post = Database['public']['Tables']['posts']['Insert'];
type GeneratedContent =
  Database['public']['Tables']['generated_content']['Row'];

export interface PostToFacebookParams {
  contentId: string;
  pageId?: string; // Optional - if not provided, will use rotation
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

  /**
   * Post content to Facebook
   * Uses account rotation if no specific page is provided
   */
  async post(params: PostToFacebookParams): Promise<PostToFacebookResult> {
    try {
      // Fetch the content
      const { data: content, error: contentError } = await supabaseAdmin
        .from('generated_content')
        .select('*')
        .eq('id', params.contentId)
        .single();

      if (contentError || !content) {
        return { success: false, error: 'Content not found' };
      }

      // Get the page to use (either specified or via rotation)
      // When using rotation, filter by content sentiment for targeted posting
      const page = params.pageId
        ? await this.getPageById(params.pageId)
        : await this.getNextAvailablePage(
            content.sentiment as 'left' | 'right' | null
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

      // Check if token is expired
      if (
        page.token_expires_at &&
        new Date(page.token_expires_at) < new Date()
      ) {
        return {
          success: false,
          error: `Token expired for page ${page.page_name}`,
        };
      }

      // Build the landing page URL with UTM params
      const landingPageUrl = this.buildLandingPageUrl(content, page);

      // IMPORTANT: Publish content BEFORE posting to Facebook
      // This ensures the landing page is accessible when Facebook scrapes it for Open Graph metadata
      await supabaseAdmin
        .from('generated_content')
        .update({ status: 'published' })
        .eq('id', content.id);

      // Post to Facebook Graph API
      const fbResult = await this.postToFacebookAPI({
        pageAccessToken: page.access_token,
        message: content.headline,
        link: landingPageUrl,
        imageUrl: content.image_url,
      });

      if (!fbResult.success) {
        // If Facebook post fails, revert content back to approved status
        await supabaseAdmin
          .from('generated_content')
          .update({ status: 'approved' })
          .eq('id', content.id);
        return { success: false, error: fbResult.error };
      }

      // Verify the post actually exists on Facebook
      const verified = await this.verifyPost(
        fbResult.postId!,
        page.access_token
      );

      if (!verified) {
        console.error(
          '[FacebookPoster] Post verification failed:',
          fbResult.postId
        );
        // Don't revert content status - it might still be visible
        // Just record the post as failed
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

      // Record the post in our database
      await this.recordPost({
        content,
        page,
        platformPostId: fbResult.postId!,
        postUrl: fbResult.postUrl!,
        verified: true,
      });

      // Sync page stats from Facebook (replaces manual increment)
      // This ensures our stats stay accurate even if posts are deleted or added outside our system
      await this.syncService.syncSinglePage(page.page_id).catch(err => {
        console.error(
          '[FacebookPoster] Failed to sync page stats after posting:',
          err
        );
        // Don't fail the post if sync fails - we can sync manually later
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

  private async getPageById(pageId: string): Promise<FacebookPage | null> {
    const { data } = await supabaseAdmin
      .from('facebook_pages')
      .select('*')
      .eq('page_id', pageId)
      .eq('status', 'active')
      .single();

    return data;
  }

  private async getNextAvailablePage(
    sentimentBias?: 'left' | 'right' | null
  ): Promise<FacebookPage | null> {
    // Build query for active pages
    let query = supabaseAdmin
      .from('facebook_pages')
      .select('*')
      .eq('status', 'active');

    // Filter by sentiment if provided
    if (sentimentBias) {
      query = query.eq('sentiment_bias', sentimentBias);
    }

    // Get pages ordered by last_post_at (oldest first for rotation)
    const { data: pages } = await query
      .order('last_post_at', { ascending: true, nullsFirst: true })
      .limit(1);

    if (!pages || pages.length === 0) {
      if (sentimentBias) {
        console.error(
          `[FacebookPoster] No active pages found with sentiment_bias='${sentimentBias}'`
        );
      } else {
        console.error('[FacebookPoster] No active pages found');
      }
      return null;
    }

    return pages[0];
  }

  private buildLandingPageUrl(
    content: GeneratedContent,
    page: FacebookPage
  ): string {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org';
    const url = new URL(`/${content.slug}`, baseUrl);

    // Add UTM parameters for tracking
    url.searchParams.set('utm_source', 'facebook');
    url.searchParams.set('utm_account', page.page_name);
    url.searchParams.set('utm_model', content.ai_model || 'unknown');
    url.searchParams.set('utm_variant', content.prompt_variant || 'default');

    console.log('[FacebookPoster] Built landing page URL:', url.toString());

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
    const baseDelay = 2000; // 2 seconds

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const apiUrl = `https://graph.facebook.com/v21.0/me/feed`;

        // Use URLSearchParams (form-encoded) like the working code
        const formParams = new URLSearchParams({
          message: params.message,
          link: params.link,
          access_token: params.pageAccessToken,
        });

        // Note: When posting a link, Facebook automatically fetches the preview image
        // from the landing page's Open Graph tags. We don't need to (and shouldn't)
        // specify 'picture' separately as it may conflict with 'link'.

        const response = await fetch(apiUrl, {
          method: 'POST',
          body: formParams,
          // No Content-Type header - let browser/fetch set it automatically
        });

        const data = await response.json();

        if (!response.ok) {
          console.error('Facebook API error:', data);

          // Check if error is transient and we should retry
          const isTransient =
            data.error?.is_transient === true || data.error?.code === 2;

          if (isTransient && attempt < maxRetries) {
            const delay = baseDelay * Math.pow(2, attempt); // Exponential backoff
            console.log(
              `[FacebookPoster] Transient error, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`
            );
            await new Promise(resolve => setTimeout(resolve, delay));
            continue; // Retry
          }

          return {
            success: false,
            error: data.error?.message || 'Facebook API error',
          };
        }

        // data.id is in format {page-id}_{post-id}
        const postId = data.id;
        const postUrl = `https://www.facebook.com/${postId}`;

        return { success: true, postId, postUrl };
      } catch (error) {
        const err = error as Error;

        if (attempt < maxRetries) {
          const delay = baseDelay * Math.pow(2, attempt);
          console.log(
            `[FacebookPoster] Network error, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries}): ${err.message}`
          );
          await new Promise(resolve => setTimeout(resolve, delay));
          continue; // Retry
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
      // Wait 3 seconds for Facebook to process the post
      await new Promise(resolve => setTimeout(resolve, 3000));

      const apiUrl = `https://graph.facebook.com/v21.0/${postId}?fields=id,created_time,message&access_token=${accessToken}`;
      const response = await fetch(apiUrl);
      const data = await response.json();

      if (!response.ok || data.error) {
        console.error('[FacebookPoster] Verification API error:', data);
        return false;
      }

      // Post exists if it has an id and created_time
      return !!(data.id && data.created_time);
    } catch (error) {
      console.error('[FacebookPoster] Verification failed:', error);
      return false;
    }
  }

  private async recordPost(params: {
    content: GeneratedContent;
    page: FacebookPage;
    platformPostId: string;
    postUrl: string;
    verified: boolean;
  }): Promise<void> {
    const post: Post = {
      content_id: params.content.id,
      platform: 'facebook',
      account_id: params.page.id, // Use UUID id, not Facebook page_id
      account_name: params.page.page_name,
      post_url: params.postUrl,
      platform_post_id: params.platformPostId, // Store Facebook post ID for deletion
      page_id: params.page.page_id, // Store Facebook page_id to get access token for deletion
      posted_at: new Date().toISOString(),
      status: params.verified ? 'posted' : 'failed', // Mark as failed if verification failed
      utm_source: 'facebook',
      utm_account: params.page.page_name,
      utm_model: params.content.ai_model,
      utm_variant: params.content.prompt_variant,
    };

    const { error } = await supabaseAdmin.from('posts').insert(post);

    if (error) {
      console.error('[FacebookPoster] Failed to record post:', error);
      throw new Error(`Failed to record post: ${error.message}`);
    }

    // Content status is already 'published' (set before posting to Facebook)
    // No need to update it again here
  }
}

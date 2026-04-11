import { injectable } from 'tsyringe';
import { supabaseAdmin } from '@/lib/supabase';
import { Database } from '@/../supabase/types';

type FacebookPage = Database['public']['Tables']['facebook_pages']['Row'];

export interface SyncPageStatsParams {
  pageId?: string; // If provided, sync only this page. Otherwise sync all active pages
  importMissing?: boolean; // If true, import pages from Facebook that aren't in database
}

export interface SyncPageStatsResult {
  success: boolean;
  pagesSynced: number;
  pagesImported: number;
  errors: Array<{ pageId: string; error: string }>;
}

interface FacebookPageStats {
  totalPosts: number;
  lastPostAt: string | null;
}

@injectable()
export class FacebookPageSyncService {
  private businessId: string;
  private systemUserToken: string;

  constructor() {
    const businessId = process.env.FACEBOOK_BUSINESS_ID;
    const systemUserToken = process.env.FACEBOOK_SYSTEM_USER_TOKEN;

    if (!businessId || !systemUserToken) {
      throw new Error('Missing Facebook environment variables');
    }

    this.businessId = businessId;
    this.systemUserToken = systemUserToken;
  }

  /**
   * Sync Facebook page stats from Facebook Graph API
   * Can sync a single page or all active pages
   * Optionally imports missing pages from Facebook
   */
  async syncPageStats(
    params: SyncPageStatsParams = {}
  ): Promise<SyncPageStatsResult> {
    const errors: Array<{ pageId: string; error: string }> = [];
    let pagesSynced = 0;
    let pagesImported = 0;

    try {
      // Step 1: Import missing pages from Facebook if requested
      if (params.importMissing && !params.pageId) {
        console.log(
          '[FacebookPageSyncService] Importing missing pages from Facebook...'
        );
        pagesImported = await this.importMissingPages(errors);
      }

      // Step 2: Get pages to sync stats
      const pages = params.pageId
        ? await this.getPageById(params.pageId)
        : await this.getAllActivePages();

      if (!pages || pages.length === 0) {
        return {
          success: false,
          pagesSynced: 0,
          pagesImported,
          errors: [
            { pageId: params.pageId || 'all', error: 'No pages found to sync' },
          ],
        };
      }

      // Step 3: Sync stats for each page
      for (const page of pages) {
        try {
          const stats = await this.fetchPageStatsFromFacebook(
            page.page_id,
            page.access_token
          );
          await this.updatePageStatsInDatabase(page.id, stats);
          pagesSynced++;
        } catch (error) {
          const err = error as Error;
          console.error(
            `[FacebookPageSyncService] Failed to sync page ${page.page_name}:`,
            err
          );
          errors.push({
            pageId: page.page_id,
            error: err.message,
          });
        }
      }

      return {
        success: errors.length === 0,
        pagesSynced,
        pagesImported,
        errors,
      };
    } catch (error) {
      const err = error as Error;
      console.error('[FacebookPageSyncService] Sync error:', err);
      return {
        success: false,
        pagesSynced,
        pagesImported,
        errors: [{ pageId: 'all', error: err.message }],
      };
    }
  }

  /**
   * Sync a single page's stats (convenience method)
   */
  async syncSinglePage(pageId: string): Promise<SyncPageStatsResult> {
    return this.syncPageStats({ pageId });
  }

  /**
   * Import pages from Facebook that aren't in the database
   * Returns the number of pages imported
   */
  private async importMissingPages(
    errors: Array<{ pageId: string; error: string }>
  ): Promise<number> {
    let imported = 0;

    try {
      // Fetch all pages from Facebook
      const fbPages = await this.fetchAllPagesFromFacebook();

      // Get existing page IDs from database
      const { data: dbPages } = await supabaseAdmin
        .from('facebook_pages')
        .select('page_id');

      const existingPageIds = new Set(dbPages?.map(p => p.page_id) || []);

      // Find missing pages
      const missingPages = fbPages.filter(
        page => !existingPageIds.has(page.id)
      );

      if (missingPages.length === 0) {
        console.log('[FacebookPageSyncService] No missing pages to import');
        return 0;
      }

      console.log(
        `[FacebookPageSyncService] Found ${missingPages.length} pages to import`
      );

      // Import each missing page
      for (const fbPage of missingPages) {
        try {
          await this.importPageToDatabase(fbPage);
          imported++;
          console.log(
            `[FacebookPageSyncService] Imported page: ${fbPage.name} (${fbPage.id})`
          );
        } catch (error) {
          const err = error as Error;
          console.error(
            `[FacebookPageSyncService] Failed to import page ${fbPage.name}:`,
            err
          );
          errors.push({
            pageId: fbPage.id,
            error: `Import failed: ${err.message}`,
          });
        }
      }

      return imported;
    } catch (error) {
      const err = error as Error;
      console.error('[FacebookPageSyncService] Failed to import pages:', err);
      errors.push({
        pageId: 'import',
        error: err.message,
      });
      return imported;
    }
  }

  /**
   * Fetch all pages owned by the business from Facebook Graph API
   */
  private async fetchAllPagesFromFacebook(): Promise<
    Array<{ id: string; name: string; access_token: string; category?: string }>
  > {
    const url = `https://graph.facebook.com/v21.0/${this.businessId}/owned_pages?fields=id,name,access_token,category&access_token=${this.systemUserToken}`;

    const response = await fetch(url);

    if (!response.ok) {
      const error = await response.json();
      throw new Error(
        error.error?.message || 'Failed to fetch pages from Facebook'
      );
    }

    const data = await response.json();
    return data.data || [];
  }

  /**
   * Import a Facebook page into the database
   */
  private async importPageToDatabase(fbPage: {
    id: string;
    name: string;
    access_token: string;
    category?: string;
  }): Promise<void> {
    // Fetch current stats for the page
    const stats = await this.fetchPageStatsFromFacebook(
      fbPage.id,
      fbPage.access_token
    );

    const { error } = await supabaseAdmin.from('facebook_pages').insert({
      page_id: fbPage.id,
      page_name: fbPage.name,
      access_token: fbPage.access_token,
      category: fbPage.category || 'Media/News Company',
      status: 'active',
      posts_count: stats.totalPosts,
      last_post_at: stats.lastPostAt,
      posts_today: 0,
      // Note: sentiment_bias is null - admin can set this manually in dashboard
    });

    if (error) {
      throw new Error(`Failed to insert page into database: ${error.message}`);
    }
  }

  private async getPageById(pageId: string): Promise<FacebookPage[]> {
    const { data } = await supabaseAdmin
      .from('facebook_pages')
      .select('*')
      .eq('page_id', pageId)
      .eq('status', 'active')
      .single();

    return data ? [data] : [];
  }

  private async getAllActivePages(): Promise<FacebookPage[]> {
    const { data } = await supabaseAdmin
      .from('facebook_pages')
      .select('*')
      .eq('status', 'active');

    return data || [];
  }

  /**
   * Fetch page stats from Facebook Graph API
   */
  private async fetchPageStatsFromFacebook(
    pageId: string,
    accessToken: string
  ): Promise<FacebookPageStats> {
    // Get post count and the most recent post's timestamp in ONE query
    // Using published_posts with summary(total_count) gets the total count
    // The since(1) parameter is required for summary to work (minimum timestamp)
    const apiUrl = `https://graph.facebook.com/v21.0/${pageId}?fields=published_posts.limit(1).summary(total_count).since(1)&access_token=${accessToken}`;

    const response = await fetch(apiUrl);

    if (!response.ok) {
      const error = await response.json();
      throw new Error(
        error.error?.message || 'Failed to fetch page stats from Facebook'
      );
    }

    const data = await response.json();

    // Get the most recent post's created_time
    const mostRecentPost = data.published_posts?.data?.[0];
    const lastPostAt = mostRecentPost?.created_time || null;

    return {
      totalPosts: data.published_posts?.summary?.total_count || 0,
      lastPostAt,
    };
  }

  /**
   * Update page stats in database
   */
  private async updatePageStatsInDatabase(
    pageUuid: string,
    stats: FacebookPageStats
  ): Promise<void> {
    const { error } = await supabaseAdmin
      .from('facebook_pages')
      .update({
        posts_count: stats.totalPosts,
        last_post_at: stats.lastPostAt,
        // Don't update posts_today - that's a daily counter managed separately
      })
      .eq('id', pageUuid);

    if (error) {
      throw new Error(`Failed to update page stats: ${error.message}`);
    }
  }
}

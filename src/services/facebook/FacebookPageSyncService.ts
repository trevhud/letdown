import { injectable } from 'tsyringe';
import { getDB, newId, nowIso, type FacebookPageRow } from '@/lib/db';

export interface SyncPageStatsParams {
  pageId?: string;
  importMissing?: boolean;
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
  private getCredentials() {
    const businessId = process.env.FACEBOOK_BUSINESS_ID;
    const systemUserToken = process.env.FACEBOOK_SYSTEM_USER_TOKEN;
    if (!businessId || !systemUserToken) {
      throw new Error('Missing Facebook environment variables');
    }
    return { businessId, systemUserToken };
  }

  async syncPageStats(
    params: SyncPageStatsParams = {}
  ): Promise<SyncPageStatsResult> {
    const errors: Array<{ pageId: string; error: string }> = [];
    let pagesSynced = 0;
    let pagesImported = 0;

    try {
      if (params.importMissing && !params.pageId) {
        pagesImported = await this.importMissingPages(errors);
      }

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
          errors.push({ pageId: page.page_id, error: err.message });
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
      return {
        success: false,
        pagesSynced,
        pagesImported,
        errors: [{ pageId: 'all', error: err.message }],
      };
    }
  }

  async syncSinglePage(pageId: string): Promise<SyncPageStatsResult> {
    return this.syncPageStats({ pageId });
  }

  private async importMissingPages(
    errors: Array<{ pageId: string; error: string }>
  ): Promise<number> {
    let imported = 0;
    try {
      const fbPages = await this.fetchAllPagesFromFacebook();
      const db = await getDB();
      const { results: dbPages } = await db
        .prepare('SELECT page_id FROM facebook_pages')
        .all<{ page_id: string }>();

      const existingPageIds = new Set((dbPages || []).map(p => p.page_id));
      const missingPages = fbPages.filter(
        page => !existingPageIds.has(page.id)
      );

      for (const fbPage of missingPages) {
        try {
          await this.importPageToDatabase(fbPage);
          imported++;
        } catch (error) {
          const err = error as Error;
          errors.push({
            pageId: fbPage.id,
            error: `Import failed: ${err.message}`,
          });
        }
      }
      return imported;
    } catch (error) {
      const err = error as Error;
      errors.push({ pageId: 'import', error: err.message });
      return imported;
    }
  }

  private async fetchAllPagesFromFacebook(): Promise<
    Array<{ id: string; name: string; access_token: string; category?: string }>
  > {
    const { businessId, systemUserToken } = this.getCredentials();
    const url = `https://graph.facebook.com/v21.0/${businessId}/owned_pages?fields=id,name,access_token,category&access_token=${systemUserToken}`;
    const response = await fetch(url);
    if (!response.ok) {
      const error = (await response.json()) as { error?: { message?: string } };
      throw new Error(
        error.error?.message || 'Failed to fetch pages from Facebook'
      );
    }
    const data = (await response.json()) as {
      data?: Array<{
        id: string;
        name: string;
        access_token: string;
        category?: string;
      }>;
    };
    return data.data || [];
  }

  private async importPageToDatabase(fbPage: {
    id: string;
    name: string;
    access_token: string;
    category?: string;
  }): Promise<void> {
    const stats = await this.fetchPageStatsFromFacebook(
      fbPage.id,
      fbPage.access_token
    );
    const db = await getDB();
    await db
      .prepare(
        `INSERT INTO facebook_pages (
           id, page_id, page_name, access_token, category, status,
           posts_count, last_post_at, posts_today, created_at
         ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, 0, ?)`
      )
      .bind(
        newId(),
        fbPage.id,
        fbPage.name,
        fbPage.access_token,
        fbPage.category || 'Media/News Company',
        stats.totalPosts,
        stats.lastPostAt,
        nowIso()
      )
      .run();
  }

  private async getPageById(pageId: string): Promise<FacebookPageRow[]> {
    const db = await getDB();
    const row = await db
      .prepare(
        "SELECT * FROM facebook_pages WHERE page_id = ? AND status = 'active'"
      )
      .bind(pageId)
      .first<FacebookPageRow>();
    return row ? [row] : [];
  }

  private async getAllActivePages(): Promise<FacebookPageRow[]> {
    const db = await getDB();
    const { results } = await db
      .prepare("SELECT * FROM facebook_pages WHERE status = 'active'")
      .all<FacebookPageRow>();
    return results || [];
  }

  private async fetchPageStatsFromFacebook(
    pageId: string,
    accessToken: string
  ): Promise<FacebookPageStats> {
    const apiUrl = `https://graph.facebook.com/v21.0/${pageId}?fields=published_posts.limit(1).summary(total_count).since(1)&access_token=${accessToken}`;
    const response = await fetch(apiUrl);
    if (!response.ok) {
      const error = (await response.json()) as { error?: { message?: string } };
      throw new Error(
        error.error?.message || 'Failed to fetch page stats from Facebook'
      );
    }
    const data = (await response.json()) as {
      published_posts?: {
        data?: Array<{ created_time?: string }>;
        summary?: { total_count?: number };
      };
    };
    const mostRecentPost = data.published_posts?.data?.[0];
    return {
      totalPosts: data.published_posts?.summary?.total_count || 0,
      lastPostAt: mostRecentPost?.created_time || null,
    };
  }

  private async updatePageStatsInDatabase(
    pageUuid: string,
    stats: FacebookPageStats
  ): Promise<void> {
    const db = await getDB();
    await db
      .prepare(
        'UPDATE facebook_pages SET posts_count = ?, last_post_at = ? WHERE id = ?'
      )
      .bind(stats.totalPosts, stats.lastPostAt, pageUuid)
      .run();
  }
}

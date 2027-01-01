import { injectable } from 'tsyringe';
import {
  IAnalyticsService,
  OverviewStats,
  ContentAnalytics,
} from '@/services/interfaces/IAnalyticsService';
import { getDB } from '@/lib/db';

// Filter out Meta's 30s headless link-safety scanner and automated crawlers
// (real human visitors scroll past 0% and don't present bot UAs)
const HUMAN_CLICK_FILTER = `
  scroll_depth > 0
  AND LOWER(COALESCE(user_agent, '')) NOT LIKE '%bot%'
  AND LOWER(COALESCE(user_agent, '')) NOT LIKE '%crawl%'
  AND LOWER(COALESCE(user_agent, '')) NOT LIKE '%spider%'
  AND LOWER(COALESCE(user_agent, '')) NOT LIKE '%facebookexternalhit%'
  AND LOWER(COALESCE(user_agent, '')) NOT LIKE '%meta-externalagent%'
  AND LOWER(COALESCE(user_agent, '')) NOT LIKE '%headlesschrome%'
`;

const HUMAN_CLICK_FILTER_C = `
  c.scroll_depth > 0
  AND LOWER(COALESCE(c.user_agent, '')) NOT LIKE '%bot%'
  AND LOWER(COALESCE(c.user_agent, '')) NOT LIKE '%crawl%'
  AND LOWER(COALESCE(c.user_agent, '')) NOT LIKE '%spider%'
  AND LOWER(COALESCE(c.user_agent, '')) NOT LIKE '%facebookexternalhit%'
  AND LOWER(COALESCE(c.user_agent, '')) NOT LIKE '%meta-externalagent%'
  AND LOWER(COALESCE(c.user_agent, '')) NOT LIKE '%headlesschrome%'
`;

@injectable()
export class ClickTrackingService implements IAnalyticsService {
  async getOverviewStats(daysBack: number = 30): Promise<OverviewStats> {
    const db = await getDB();
    const now = new Date();
    const cutoff7Days = new Date(
      now.getTime() - 7 * 24 * 60 * 60 * 1000
    ).toISOString();
    const cutoff30Days = new Date(
      now.getTime() - daysBack * 24 * 60 * 60 * 1000
    ).toISOString();

    const [totalRow, last7Row, last30Row, avgRow] = await Promise.all([
      db
        .prepare(`SELECT COUNT(*) as cnt FROM clicks WHERE ${HUMAN_CLICK_FILTER}`)
        .first<{ cnt: number }>(),
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM clicks WHERE clicked_at >= ? AND ${HUMAN_CLICK_FILTER}`
        )
        .bind(cutoff7Days)
        .first<{ cnt: number }>(),
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM clicks WHERE clicked_at >= ? AND ${HUMAN_CLICK_FILTER}`
        )
        .bind(cutoff30Days)
        .first<{ cnt: number }>(),
      db
        .prepare(
          `SELECT AVG(time_on_page) as avg_time, AVG(scroll_depth) as avg_scroll FROM clicks WHERE clicked_at >= ? AND time_on_page IS NOT NULL AND scroll_depth IS NOT NULL AND ${HUMAN_CLICK_FILTER}`
        )
        .bind(cutoff30Days)
        .first<{ avg_time: number | null; avg_scroll: number | null }>(),
    ]);

    const { results: topRows } = await db
      .prepare(
        `SELECT gc.id as contentId, gc.headline, gc.slug,
                COUNT(c.id) as clicks,
                AVG(COALESCE(c.time_on_page, 0)) as avgTimeOnPage,
                AVG(COALESCE(c.scroll_depth, 0)) as avgScrollDepth
         FROM clicks c
         INNER JOIN posts p ON p.id = c.post_id
         INNER JOIN generated_content gc ON gc.id = p.content_id
         WHERE c.clicked_at >= ? AND ${HUMAN_CLICK_FILTER_C}
         GROUP BY gc.id
         ORDER BY clicks DESC
         LIMIT 10`
      )
      .bind(cutoff30Days)
      .all<{
        contentId: string;
        headline: string;
        slug: string | null;
        clicks: number;
        avgTimeOnPage: number;
        avgScrollDepth: number;
      }>();

    const topContent = (topRows || []).map(r => ({
      contentId: r.contentId,
      headline: r.headline,
      slug: r.slug || '',
      clicks: Number(r.clicks || 0),
      avgTimeOnPage: Number(r.avgTimeOnPage || 0),
      avgScrollDepth: Number(r.avgScrollDepth || 0),
    }));

    const { results: platformRows } = await db
      .prepare(
        `SELECT COALESCE(utm_source, 'unknown') as platform, COUNT(*) as clicks
         FROM clicks
         WHERE clicked_at >= ? AND utm_source IS NOT NULL AND ${HUMAN_CLICK_FILTER}
         GROUP BY utm_source
         ORDER BY clicks DESC`
      )
      .bind(cutoff30Days)
      .all<{ platform: string; clicks: number }>();

    const totalPlatformClicks = (platformRows || []).reduce(
      (sum, r) => sum + Number(r.clicks || 0),
      0
    );
    const platformBreakdown = (platformRows || []).map(r => ({
      platform: r.platform,
      clicks: Number(r.clicks || 0),
      percentage:
        totalPlatformClicks > 0
          ? (Number(r.clicks || 0) / totalPlatformClicks) * 100
          : 0,
    }));

    const { results: sentimentRows } = await db
      .prepare(
        `SELECT gc.sentiment,
                COUNT(c.id) as clicks,
                AVG(c.time_on_page) as avg_time,
                AVG(c.scroll_depth) as avg_scroll
         FROM clicks c
         INNER JOIN posts p ON p.id = c.post_id
         INNER JOIN generated_content gc ON gc.id = p.content_id
         WHERE c.clicked_at >= ? AND ${HUMAN_CLICK_FILTER_C}
         GROUP BY gc.sentiment`
      )
      .bind(cutoff30Days)
      .all<{
        sentiment: string;
        clicks: number;
        avg_time: number | null;
        avg_scroll: number | null;
      }>();

    const sentimentPerformance = {
      left: { clicks: 0, avgTimeOnPage: 0, avgScrollDepth: 0 },
      right: { clicks: 0, avgTimeOnPage: 0, avgScrollDepth: 0 },
    };
    for (const r of sentimentRows || []) {
      if (r.sentiment === 'left' || r.sentiment === 'right') {
        sentimentPerformance[r.sentiment] = {
          clicks: Number(r.clicks || 0),
          avgTimeOnPage: Number(r.avg_time || 0),
          avgScrollDepth: Number(r.avg_scroll || 0),
        };
      }
    }

    const [summaryRow, variantRowsRes, platformPerfRes, pageRowsRes] =
      await Promise.all([
        db
          .prepare(
            `SELECT COUNT(*) as total_posts,
                  COALESCE(SUM(impressions), 0) as total_impressions,
                  COALESCE(SUM(fb_clicks), 0) as total_fb_clicks,
                  COALESCE(SUM(reactions), 0) as total_reactions,
                  COALESCE(SUM(comments), 0) as total_comments,
                  COALESCE(SUM(shares), 0) as total_shares,
                  MAX(metrics_synced_at) as last_synced_at
           FROM posts
           WHERE status = 'posted'`
          )
          .first<{
            total_posts: number;
            total_impressions: number;
            total_fb_clicks: number;
            total_reactions: number;
            total_comments: number;
            total_shares: number;
            last_synced_at: string | null;
          }>(),
        db
          .prepare(
            `SELECT COALESCE(p.utm_variant, 'default') as variant,
                  COUNT(DISTINCT p.id) as posts,
                  COALESCE(SUM(p.impressions), 0) as impressions,
                  COALESCE(SUM(p.fb_clicks), 0) as fb_clicks,
                  COALESCE(SUM(p.reactions), 0) as reactions,
                  COALESCE(SUM(p.comments), 0) as comments,
                  COALESCE(SUM(p.shares), 0) as shares,
                  (SELECT COUNT(*) FROM clicks c WHERE COALESCE(c.utm_variant, 'default') = COALESCE(p.utm_variant, 'default') AND ${HUMAN_CLICK_FILTER_C}) as site_clicks,
                  (SELECT AVG(c.time_on_page) FROM clicks c WHERE COALESCE(c.utm_variant, 'default') = COALESCE(p.utm_variant, 'default') AND c.time_on_page IS NOT NULL AND ${HUMAN_CLICK_FILTER_C}) as avg_time,
                  (SELECT AVG(c.scroll_depth) FROM clicks c WHERE COALESCE(c.utm_variant, 'default') = COALESCE(p.utm_variant, 'default') AND c.scroll_depth IS NOT NULL AND ${HUMAN_CLICK_FILTER_C}) as avg_scroll
           FROM posts p
           WHERE p.status = 'posted'
           GROUP BY COALESCE(p.utm_variant, 'default')
           ORDER BY impressions DESC, posts DESC`
          )
          .all<{
            variant: string;
            posts: number;
            impressions: number;
            fb_clicks: number;
            reactions: number;
            comments: number;
            shares: number;
            site_clicks: number;
            avg_time: number | null;
            avg_scroll: number | null;
          }>(),
        db
          .prepare(
            `SELECT p.platform as platform,
                  COUNT(DISTINCT p.id) as posts,
                  COALESCE(SUM(p.impressions), 0) as impressions,
                  COALESCE(SUM(p.fb_clicks), 0) as fb_clicks,
                  COALESCE(SUM(p.reactions), 0) as reactions,
                  COALESCE(SUM(p.comments), 0) as comments,
                  COALESCE(SUM(p.shares), 0) as shares,
                  (SELECT COUNT(*)
                   FROM clicks c
                   LEFT JOIN posts p2 ON p2.id = c.post_id
                   WHERE COALESCE(p2.platform, LOWER(c.utm_source)) = p.platform
                     AND ${HUMAN_CLICK_FILTER_C}) as site_clicks
           FROM posts p
           WHERE p.status = 'posted'
           GROUP BY p.platform
           ORDER BY impressions DESC, site_clicks DESC, posts DESC`
          )
          .all<{
            platform: string;
            posts: number;
            impressions: number;
            fb_clicks: number;
            reactions: number;
            comments: number;
            shares: number;
            site_clicks: number;
          }>(),
        db
          .prepare(
            `SELECT p.account_name as page_name,
                  fp.sentiment_bias as sentiment_bias,
                  COUNT(DISTINCT p.id) as posts,
                  COALESCE(SUM(p.impressions), 0) as impressions,
                  COALESCE(SUM(p.fb_clicks), 0) as fb_clicks,
                  (SELECT COUNT(*) FROM clicks c WHERE c.utm_account = p.account_name AND ${HUMAN_CLICK_FILTER_C}) as site_clicks
           FROM posts p
           LEFT JOIN facebook_pages fp ON fp.page_id = p.page_id
           WHERE p.status = 'posted'
           GROUP BY p.account_name
           ORDER BY impressions DESC, site_clicks DESC`
          )
          .all<{
            page_name: string;
            sentiment_bias: string | null;
            posts: number;
            impressions: number;
            fb_clicks: number;
            site_clicks: number;
          }>(),
      ]);

    // Safe fallback for Facebook page cohort A/B query in case local DB hasn't applied the cohort column yet
    type CohortRow = {
      cohort: string;
      pages_count: number;
      posts: number;
      impressions: number;
      fb_clicks: number;
      reactions: number;
      comments: number;
      shares: number;
      site_clicks: number;
    };
    let cohortRows: CohortRow[] = [];
    try {
      const cohortRes = await db
        .prepare(
          `SELECT COALESCE(fp.cohort, 'link_only') as cohort,
                  COUNT(DISTINCT COALESCE(p.page_id, p.account_name)) as pages_count,
                  COUNT(DISTINCT p.id) as posts,
                  COALESCE(SUM(p.impressions), 0) as impressions,
                  COALESCE(SUM(p.fb_clicks), 0) as fb_clicks,
                  COALESCE(SUM(p.reactions), 0) as reactions,
                  COALESCE(SUM(p.comments), 0) as comments,
                  COALESCE(SUM(p.shares), 0) as shares,
                  (SELECT COUNT(*)
                   FROM clicks c
                   INNER JOIN posts p2 ON p2.id = c.post_id
                   LEFT JOIN facebook_pages fp2 ON fp2.page_id = p2.page_id
                   WHERE p2.status = 'posted'
                     AND p2.platform = 'facebook'
                     AND COALESCE(fp2.cohort, 'link_only') = COALESCE(fp.cohort, 'link_only')
                     AND ${HUMAN_CLICK_FILTER_C}) as site_clicks
           FROM posts p
           LEFT JOIN facebook_pages fp ON fp.page_id = p.page_id
           WHERE p.status = 'posted' AND p.platform = 'facebook'
           GROUP BY COALESCE(fp.cohort, 'link_only')
           ORDER BY cohort ASC`
        )
        .all<CohortRow>();
      cohortRows = cohortRes.results || [];
    } catch {
      try {
        const fallbackRes = await db
          .prepare(
            `SELECT 'link_only' as cohort,
                    COUNT(DISTINCT COALESCE(p.page_id, p.account_name)) as pages_count,
                    COUNT(DISTINCT p.id) as posts,
                    COALESCE(SUM(p.impressions), 0) as impressions,
                    COALESCE(SUM(p.fb_clicks), 0) as fb_clicks,
                    COALESCE(SUM(p.reactions), 0) as reactions,
                    COALESCE(SUM(p.comments), 0) as comments,
                    COALESCE(SUM(p.shares), 0) as shares,
                    (SELECT COUNT(*)
                     FROM clicks c
                     INNER JOIN posts p2 ON p2.id = c.post_id
                     WHERE p2.status = 'posted'
                       AND p2.platform = 'facebook'
                       AND ${HUMAN_CLICK_FILTER_C}) as site_clicks
             FROM posts p
             WHERE p.status = 'posted' AND p.platform = 'facebook'
             HAVING COUNT(DISTINCT p.id) > 0`
          )
          .all<CohortRow>();
        cohortRows = fallbackRes.results || [];
      } catch {
        cohortRows = [];
      }
    }

    const totalImpressions = Number(summaryRow?.total_impressions || 0);
    const totalClicksAll = Number(totalRow?.cnt || 0);
    const totalFbClicks = Number(summaryRow?.total_fb_clicks || 0);
    const effectiveClicks = Math.max(totalClicksAll, totalFbClicks);

    const impressionsSummary = {
      totalPosts: Number(summaryRow?.total_posts || 0),
      totalImpressions,
      totalFbClicks,
      totalReactions: Number(summaryRow?.total_reactions || 0),
      totalComments: Number(summaryRow?.total_comments || 0),
      totalShares: Number(summaryRow?.total_shares || 0),
      ctr:
        totalImpressions > 0 ? (effectiveClicks / totalImpressions) * 100 : 0,
      lastSyncedAt: summaryRow?.last_synced_at || null,
    };

    const variantPerformance = (variantRowsRes.results || []).map(r => {
      const imp = Number(r.impressions || 0);
      const reactions = Number(r.reactions || 0);
      const comments = Number(r.comments || 0);
      const shares = Number(r.shares || 0);
      const clicks = Math.max(
        Number(r.site_clicks || 0),
        Number(r.fb_clicks || 0)
      );
      return {
        variant: r.variant,
        posts: Number(r.posts || 0),
        impressions: imp,
        fbClicks: Number(r.fb_clicks || 0),
        siteClicks: Number(r.site_clicks || 0),
        ctr: imp > 0 ? (clicks / imp) * 100 : 0,
        reactions,
        comments,
        shares,
        engagement: reactions + comments + shares,
        avgTimeOnPage: Math.round(Number(r.avg_time || 0)),
        avgScrollDepth: Math.round(Number(r.avg_scroll || 0)),
      };
    });

    const platformPerformance = (platformPerfRes.results || []).map(r => {
      const imp = Number(r.impressions || 0);
      const reactions = Number(r.reactions || 0);
      const comments = Number(r.comments || 0);
      const shares = Number(r.shares || 0);
      const clicks = Math.max(
        Number(r.site_clicks || 0),
        Number(r.fb_clicks || 0)
      );
      return {
        platform: r.platform,
        posts: Number(r.posts || 0),
        impressions: imp,
        fbClicks: Number(r.fb_clicks || 0),
        siteClicks: Number(r.site_clicks || 0),
        ctr: imp > 0 ? (clicks / imp) * 100 : 0,
        reactions,
        comments,
        shares,
        engagement: reactions + comments + shares,
      };
    });

    const cohortPerformance = cohortRows.map(r => {
      const imp = Number(r.impressions || 0);
      const reactions = Number(r.reactions || 0);
      const comments = Number(r.comments || 0);
      const shares = Number(r.shares || 0);
      const clicks = Math.max(
        Number(r.site_clicks || 0),
        Number(r.fb_clicks || 0)
      );
      return {
        cohort: r.cohort,
        pagesCount: Number(r.pages_count || 0),
        posts: Number(r.posts || 0),
        impressions: imp,
        fbClicks: Number(r.fb_clicks || 0),
        siteClicks: Number(r.site_clicks || 0),
        ctr: imp > 0 ? (clicks / imp) * 100 : 0,
        reactions,
        comments,
        shares,
        engagement: reactions + comments + shares,
      };
    });

    const pagePerformance = (pageRowsRes.results || []).map(r => {
      const imp = Number(r.impressions || 0);
      const clicks = Math.max(
        Number(r.site_clicks || 0),
        Number(r.fb_clicks || 0)
      );
      return {
        pageName: r.page_name,
        sentimentBias: r.sentiment_bias,
        posts: Number(r.posts || 0),
        impressions: imp,
        fbClicks: Number(r.fb_clicks || 0),
        siteClicks: Number(r.site_clicks || 0),
        ctr: imp > 0 ? (clicks / imp) * 100 : 0,
      };
    });

    return {
      totalClicks: totalClicksAll,
      totalClicksLast7Days: Number(last7Row?.cnt || 0),
      totalClicksLast30Days: Number(last30Row?.cnt || 0),
      avgTimeOnPage: Math.round(Number(avgRow?.avg_time || 0)),
      avgScrollDepth: Math.round(Number(avgRow?.avg_scroll || 0)),
      topContent,
      platformBreakdown,
      sentimentPerformance,
      impressionsSummary,
      variantPerformance,
      platformPerformance,
      cohortPerformance,
      pagePerformance,
    };
  }

  async getContentAnalytics(
    contentId: string
  ): Promise<ContentAnalytics | null> {
    const db = await getDB();
    const content = await db
      .prepare(
        'SELECT id, headline, slug, sentiment FROM generated_content WHERE id = ?'
      )
      .bind(contentId)
      .first<{
        id: string;
        headline: string;
        slug: string | null;
        sentiment: string;
      }>();

    if (!content) return null;

    const { results: clicks } = await db
      .prepare(
        `SELECT c.*, p.utm_source as post_utm_source, p.utm_account as post_utm_account
         FROM clicks c
         INNER JOIN posts p ON p.id = c.post_id
         WHERE p.content_id = ? AND ${HUMAN_CLICK_FILTER_C}`
      )
      .bind(contentId)
      .all<{
        id: string;
        session_id: string;
        clicked_at: string | null;
        time_on_page: number | null;
        scroll_depth: number | null;
        post_utm_source: string | null;
        post_utm_account: string | null;
      }>();

    if (!clicks || clicks.length === 0) {
      return {
        contentId: content.id,
        headline: content.headline,
        slug: content.slug || '',
        sentiment: content.sentiment,
        totalClicks: 0,
        uniqueSessions: 0,
        avgTimeOnPage: 0,
        avgScrollDepth: 0,
        clicksByPlatform: [],
        clicksByDay: [],
        engagementDistribution: {
          timeOnPage: {
            under30s: 0,
            between30sAnd1m: 0,
            between1mAnd3m: 0,
            over3m: 0,
          },
          scrollDepth: {
            under25: 0,
            between25And50: 0,
            between50And75: 0,
            over75: 0,
          },
        },
      };
    }

    const totalClicks = clicks.length;
    const uniqueSessions = new Set(clicks.map(c => c.session_id)).size;
    const avgTimeOnPage =
      clicks.reduce((sum, c) => sum + (c.time_on_page || 0), 0) / totalClicks;
    const avgScrollDepth =
      clicks.reduce((sum, c) => sum + (c.scroll_depth || 0), 0) / totalClicks;

    const platformMap = new Map<string, Map<string, number>>();
    clicks.forEach(click => {
      const platform = click.post_utm_source || 'unknown';
      const account = click.post_utm_account || 'unknown';
      if (!platformMap.has(platform)) platformMap.set(platform, new Map());
      const accountMap = platformMap.get(platform)!;
      accountMap.set(account, (accountMap.get(account) || 0) + 1);
    });

    const clicksByPlatform: Array<{
      platform: string;
      account: string;
      clicks: number;
    }> = [];
    platformMap.forEach((accounts, platform) => {
      accounts.forEach((count, account) => {
        clicksByPlatform.push({ platform, account, clicks: count });
      });
    });
    clicksByPlatform.sort((a, b) => b.clicks - a.clicks);

    const dayMap = new Map<string, number>();
    clicks.forEach(click => {
      const clickedAt = click.clicked_at || new Date().toISOString();
      const date = new Date(clickedAt).toISOString().split('T')[0];
      dayMap.set(date, (dayMap.get(date) || 0) + 1);
    });

    const clicksByDay = Array.from(dayMap.entries())
      .map(([date, count]) => ({ date, clicks: count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const timeOnPage = {
      under30s: 0,
      between30sAnd1m: 0,
      between1mAnd3m: 0,
      over3m: 0,
    };
    const scrollDepth = {
      under25: 0,
      between25And50: 0,
      between50And75: 0,
      over75: 0,
    };

    clicks.forEach(click => {
      const t = click.time_on_page || 0;
      if (t < 30) timeOnPage.under30s++;
      else if (t < 60) timeOnPage.between30sAnd1m++;
      else if (t < 180) timeOnPage.between1mAnd3m++;
      else timeOnPage.over3m++;

      const s = click.scroll_depth || 0;
      if (s < 25) scrollDepth.under25++;
      else if (s < 50) scrollDepth.between25And50++;
      else if (s < 75) scrollDepth.between50And75++;
      else scrollDepth.over75++;
    });

    return {
      contentId: content.id,
      headline: content.headline,
      slug: content.slug || '',
      sentiment: content.sentiment,
      totalClicks,
      uniqueSessions,
      avgTimeOnPage: Math.round(avgTimeOnPage),
      avgScrollDepth: Math.round(avgScrollDepth),
      clicksByPlatform,
      clicksByDay,
      engagementDistribution: { timeOnPage, scrollDepth },
    };
  }

  async getClicksByPlatform(): Promise<
    Array<{ platform: string; clicks: number }>
  > {
    const db = await getDB();
    const { results } = await db
      .prepare(
        `SELECT COALESCE(utm_source, 'unknown') as platform, COUNT(*) as clicks
         FROM clicks
         GROUP BY utm_source
         ORDER BY clicks DESC`
      )
      .all<{ platform: string; clicks: number }>();

    return (results || []).map(r => ({
      platform: r.platform,
      clicks: Number(r.clicks || 0),
    }));
  }

  async getEngagementMetrics(): Promise<{
    totalEngagements: number;
    byType: Array<{ type: string; count: number }>;
  }> {
    const db = await getDB();
    const { results } = await db
      .prepare(
        'SELECT type, COUNT(*) as count FROM engagements GROUP BY type ORDER BY count DESC'
      )
      .all<{ type: string; count: number }>();

    const byType = (results || []).map(r => ({
      type: r.type,
      count: Number(r.count || 0),
    }));
    const totalEngagements = byType.reduce((sum, r) => sum + r.count, 0);

    return { totalEngagements, byType };
  }
}

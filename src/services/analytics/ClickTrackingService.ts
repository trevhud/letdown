import { injectable } from 'tsyringe';
import {
  IAnalyticsService,
  OverviewStats,
  ContentAnalytics,
} from '@/services/interfaces/IAnalyticsService';
import { getDB } from '@/lib/db';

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
      db.prepare('SELECT COUNT(*) as cnt FROM clicks').first<{ cnt: number }>(),
      db
        .prepare('SELECT COUNT(*) as cnt FROM clicks WHERE clicked_at >= ?')
        .bind(cutoff7Days)
        .first<{ cnt: number }>(),
      db
        .prepare('SELECT COUNT(*) as cnt FROM clicks WHERE clicked_at >= ?')
        .bind(cutoff30Days)
        .first<{ cnt: number }>(),
      db
        .prepare(
          'SELECT AVG(time_on_page) as avg_time, AVG(scroll_depth) as avg_scroll FROM clicks WHERE clicked_at >= ? AND time_on_page IS NOT NULL AND scroll_depth IS NOT NULL'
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
         WHERE c.clicked_at >= ?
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
         WHERE clicked_at >= ? AND utm_source IS NOT NULL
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
         WHERE c.clicked_at >= ?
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

    return {
      totalClicks: Number(totalRow?.cnt || 0),
      totalClicksLast7Days: Number(last7Row?.cnt || 0),
      totalClicksLast30Days: Number(last30Row?.cnt || 0),
      avgTimeOnPage: Math.round(Number(avgRow?.avg_time || 0)),
      avgScrollDepth: Math.round(Number(avgRow?.avg_scroll || 0)),
      topContent,
      platformBreakdown,
      sentimentPerformance,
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
         WHERE p.content_id = ?`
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

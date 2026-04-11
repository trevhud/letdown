import { injectable } from 'tsyringe';
import {
  IAnalyticsService,
  OverviewStats,
  ContentAnalytics,
} from '@/services/interfaces/IAnalyticsService';
import { supabaseAdmin } from '@/lib/supabase';

@injectable()
export class ClickTrackingService implements IAnalyticsService {
  async getOverviewStats(daysBack: number = 30): Promise<OverviewStats> {
    const now = new Date();
    const cutoff7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const cutoff30Days = new Date(
      now.getTime() - daysBack * 24 * 60 * 60 * 1000
    );

    // Total clicks all time
    const { count: totalClicks } = await supabaseAdmin
      .from('clicks')
      .select('*', { count: 'exact', head: true });

    // Total clicks last 7 days
    const { count: totalClicksLast7Days } = await supabaseAdmin
      .from('clicks')
      .select('*', { count: 'exact', head: true })
      .gte('clicked_at', cutoff7Days.toISOString());

    // Total clicks last 30 days
    const { count: totalClicksLast30Days } = await supabaseAdmin
      .from('clicks')
      .select('*', { count: 'exact', head: true })
      .gte('clicked_at', cutoff30Days.toISOString());

    // Average time on page and scroll depth (last 30 days)
    const { data: avgMetrics } = await supabaseAdmin
      .from('clicks')
      .select('time_on_page, scroll_depth')
      .gte('clicked_at', cutoff30Days.toISOString())
      .not('time_on_page', 'is', null)
      .not('scroll_depth', 'is', null);

    const avgTimeOnPage =
      avgMetrics && avgMetrics.length > 0
        ? avgMetrics.reduce((sum, m) => sum + (m.time_on_page || 0), 0) /
          avgMetrics.length
        : 0;

    const avgScrollDepth =
      avgMetrics && avgMetrics.length > 0
        ? avgMetrics.reduce((sum, m) => sum + (m.scroll_depth || 0), 0) /
          avgMetrics.length
        : 0;

    // Top content by clicks (last 30 days)
    const { data: topContentData } = await supabaseAdmin
      .from('clicks')
      .select(
        `
        post_id,
        time_on_page,
        scroll_depth,
        posts!inner (
          content_id,
          generated_content!inner (
            id,
            headline,
            slug
          )
        )
      `
      )
      .gte('clicked_at', cutoff30Days.toISOString());

    // Aggregate by content
    const contentMap = new Map<
      string,
      {
        contentId: string;
        headline: string;
        slug: string;
        clicks: number;
        totalTime: number;
        totalScroll: number;
      }
    >();

    topContentData?.forEach(click => {
      const posts = click.posts as {
        generated_content?: { id: string; headline: string; slug: string };
      } | null;
      const content = posts?.generated_content;
      if (!content) return;

      const existing = contentMap.get(content.id) || {
        contentId: content.id,
        headline: content.headline,
        slug: content.slug,
        clicks: 0,
        totalTime: 0,
        totalScroll: 0,
      };

      existing.clicks++;
      existing.totalTime += click.time_on_page || 0;
      existing.totalScroll += click.scroll_depth || 0;
      contentMap.set(content.id, existing);
    });

    const topContent = Array.from(contentMap.values())
      .map(c => ({
        contentId: c.contentId,
        headline: c.headline,
        slug: c.slug,
        clicks: c.clicks,
        avgTimeOnPage: c.clicks > 0 ? c.totalTime / c.clicks : 0,
        avgScrollDepth: c.clicks > 0 ? c.totalScroll / c.clicks : 0,
      }))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 10);

    // Platform breakdown
    const { data: platformData } = await supabaseAdmin
      .from('clicks')
      .select('utm_source')
      .gte('clicked_at', cutoff30Days.toISOString())
      .not('utm_source', 'is', null);

    const platformCounts = new Map<string, number>();
    platformData?.forEach(click => {
      const platform = click.utm_source || 'unknown';
      platformCounts.set(platform, (platformCounts.get(platform) || 0) + 1);
    });

    const totalPlatformClicks = Array.from(platformCounts.values()).reduce(
      (a, b) => a + b,
      0
    );
    const platformBreakdown = Array.from(platformCounts.entries())
      .map(([platform, clicks]) => ({
        platform,
        clicks,
        percentage:
          totalPlatformClicks > 0 ? (clicks / totalPlatformClicks) * 100 : 0,
      }))
      .sort((a, b) => b.clicks - a.clicks);

    // Sentiment performance
    const { data: sentimentData } = await supabaseAdmin
      .from('clicks')
      .select(
        `
        time_on_page,
        scroll_depth,
        posts!inner (
          generated_content!inner (
            sentiment
          )
        )
      `
      )
      .gte('clicked_at', cutoff30Days.toISOString());

    const leftClicks: number[] = [];
    const leftTimes: number[] = [];
    const leftScrolls: number[] = [];
    const rightClicks: number[] = [];
    const rightTimes: number[] = [];
    const rightScrolls: number[] = [];

    sentimentData?.forEach(click => {
      const posts = click.posts as {
        generated_content?: { sentiment: string };
      } | null;
      const sentiment = posts?.generated_content?.sentiment;
      if (sentiment === 'left') {
        leftClicks.push(1);
        if (click.time_on_page) leftTimes.push(click.time_on_page);
        if (click.scroll_depth) leftScrolls.push(click.scroll_depth);
      } else if (sentiment === 'right') {
        rightClicks.push(1);
        if (click.time_on_page) rightTimes.push(click.time_on_page);
        if (click.scroll_depth) rightScrolls.push(click.scroll_depth);
      }
    });

    const sentimentPerformance = {
      left: {
        clicks: leftClicks.length,
        avgTimeOnPage:
          leftTimes.length > 0
            ? leftTimes.reduce((a, b) => a + b, 0) / leftTimes.length
            : 0,
        avgScrollDepth:
          leftScrolls.length > 0
            ? leftScrolls.reduce((a, b) => a + b, 0) / leftScrolls.length
            : 0,
      },
      right: {
        clicks: rightClicks.length,
        avgTimeOnPage:
          rightTimes.length > 0
            ? rightTimes.reduce((a, b) => a + b, 0) / rightTimes.length
            : 0,
        avgScrollDepth:
          rightScrolls.length > 0
            ? rightScrolls.reduce((a, b) => a + b, 0) / rightScrolls.length
            : 0,
      },
    };

    return {
      totalClicks: totalClicks || 0,
      totalClicksLast7Days: totalClicksLast7Days || 0,
      totalClicksLast30Days: totalClicksLast30Days || 0,
      avgTimeOnPage: Math.round(avgTimeOnPage),
      avgScrollDepth: Math.round(avgScrollDepth),
      topContent,
      platformBreakdown,
      sentimentPerformance,
    };
  }

  async getContentAnalytics(
    contentId: string
  ): Promise<ContentAnalytics | null> {
    // Get content details
    const { data: content } = await supabaseAdmin
      .from('generated_content')
      .select('id, headline, slug, sentiment')
      .eq('id', contentId)
      .single();

    if (!content) return null;

    // Get all clicks for this content
    const { data: clicks } = await supabaseAdmin
      .from('clicks')
      .select(
        `
        *,
        posts!inner (
          content_id,
          utm_source,
          utm_account
        )
      `
      )
      .eq('posts.content_id', contentId);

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

    // Basic metrics
    const totalClicks = clicks.length;
    const uniqueSessions = new Set(clicks.map(c => c.session_id)).size;
    const avgTimeOnPage =
      clicks.reduce((sum, c) => sum + (c.time_on_page || 0), 0) / totalClicks;
    const avgScrollDepth =
      clicks.reduce((sum, c) => sum + (c.scroll_depth || 0), 0) / totalClicks;

    // Clicks by platform
    const platformMap = new Map<string, Map<string, number>>();
    clicks.forEach(click => {
      const posts = click.posts as {
        utm_source?: string;
        utm_account?: string;
      } | null;
      const platform = posts?.utm_source || 'unknown';
      const account = posts?.utm_account || 'unknown';

      if (!platformMap.has(platform)) {
        platformMap.set(platform, new Map());
      }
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

    // Clicks by day
    const dayMap = new Map<string, number>();
    clicks.forEach(click => {
      const clickedAt = click.clicked_at || new Date().toISOString();
      const date = new Date(clickedAt).toISOString().split('T')[0];
      dayMap.set(date, (dayMap.get(date) || 0) + 1);
    });

    const clicksByDay = Array.from(dayMap.entries())
      .map(([date, clicks]) => ({ date, clicks }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Engagement distribution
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
      // Time on page distribution
      if ((click.time_on_page || 0) < 30) {
        timeOnPage.under30s++;
      } else if ((click.time_on_page || 0) < 60) {
        timeOnPage.between30sAnd1m++;
      } else if ((click.time_on_page || 0) < 180) {
        timeOnPage.between1mAnd3m++;
      } else {
        timeOnPage.over3m++;
      }

      // Scroll depth distribution
      if ((click.scroll_depth || 0) < 25) {
        scrollDepth.under25++;
      } else if ((click.scroll_depth || 0) < 50) {
        scrollDepth.between25And50++;
      } else if ((click.scroll_depth || 0) < 75) {
        scrollDepth.between50And75++;
      } else {
        scrollDepth.over75++;
      }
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
      engagementDistribution: {
        timeOnPage,
        scrollDepth,
      },
    };
  }

  async getClicksByPlatform(): Promise<
    Array<{ platform: string; clicks: number }>
  > {
    const { data: clicks } = await supabaseAdmin
      .from('clicks')
      .select('utm_source');

    const platformCounts = new Map<string, number>();
    clicks?.forEach(click => {
      const platform = click.utm_source || 'unknown';
      platformCounts.set(platform, (platformCounts.get(platform) || 0) + 1);
    });

    return Array.from(platformCounts.entries())
      .map(([platform, clicks]) => ({ platform, clicks }))
      .sort((a, b) => b.clicks - a.clicks);
  }

  async getEngagementMetrics(): Promise<{
    totalEngagements: number;
    byType: Array<{ type: string; count: number }>;
  }> {
    const { data: engagements, count: totalEngagements } = await supabaseAdmin
      .from('engagements')
      .select('type', { count: 'exact' });

    const typeCounts = new Map<string, number>();
    engagements?.forEach(engagement => {
      typeCounts.set(
        engagement.type,
        (typeCounts.get(engagement.type) || 0) + 1
      );
    });

    const byType = Array.from(typeCounts.entries())
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count);

    return {
      totalEngagements: totalEngagements || 0,
      byType,
    };
  }
}

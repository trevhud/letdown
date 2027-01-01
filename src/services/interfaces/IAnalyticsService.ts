/**
 * Analytics service interface for tracking and reporting on clicks, engagement, and content performance
 */

export interface OverviewStats {
  totalClicks: number;
  totalClicksLast7Days: number;
  totalClicksLast30Days: number;
  avgTimeOnPage: number; // Average seconds
  avgScrollDepth: number; // Average percentage (0-100)
  topContent: Array<{
    contentId: string;
    headline: string;
    slug: string;
    clicks: number;
    avgTimeOnPage: number;
    avgScrollDepth: number;
  }>;
  platformBreakdown: Array<{
    platform: string;
    clicks: number;
    percentage: number;
  }>;
  sentimentPerformance: {
    left: {
      clicks: number;
      avgTimeOnPage: number;
      avgScrollDepth: number;
    };
    right: {
      clicks: number;
      avgTimeOnPage: number;
      avgScrollDepth: number;
    };
  };
  impressionsSummary: {
    totalPosts: number;
    totalImpressions: number;
    totalFbClicks: number;
    totalReactions: number;
    totalComments: number;
    totalShares: number;
    ctr: number; // percentage 0-100
    lastSyncedAt: string | null;
  };
  variantPerformance: Array<{
    variant: string;
    posts: number;
    impressions: number;
    fbClicks: number;
    siteClicks: number;
    ctr: number;
    reactions: number;
    comments: number;
    shares: number;
    engagement: number;
    avgTimeOnPage: number;
    avgScrollDepth: number;
  }>;
  platformPerformance: Array<{
    platform: string;
    posts: number;
    impressions: number;
    fbClicks: number;
    siteClicks: number;
    ctr: number;
    reactions: number;
    comments: number;
    shares: number;
    engagement: number;
  }>;
  cohortPerformance: Array<{
    cohort: string;
    pagesCount: number;
    posts: number;
    impressions: number;
    fbClicks: number;
    siteClicks: number;
    ctr: number;
    reactions: number;
    comments: number;
    shares: number;
    engagement: number;
  }>;
  pagePerformance: Array<{
    pageName: string;
    sentimentBias: string | null;
    posts: number;
    impressions: number;
    fbClicks: number;
    siteClicks: number;
    ctr: number;
  }>;
}

export interface ContentAnalytics {
  contentId: string;
  headline: string;
  slug: string;
  sentiment: string;
  totalClicks: number;
  uniqueSessions: number;
  avgTimeOnPage: number;
  avgScrollDepth: number;
  clicksByPlatform: Array<{
    platform: string;
    account: string;
    clicks: number;
  }>;
  clicksByDay: Array<{
    date: string;
    clicks: number;
  }>;
  engagementDistribution: {
    timeOnPage: {
      under30s: number;
      between30sAnd1m: number;
      between1mAnd3m: number;
      over3m: number;
    };
    scrollDepth: {
      under25: number;
      between25And50: number;
      between50And75: number;
      over75: number;
    };
  };
}

export interface IAnalyticsService {
  /**
   * Get overview statistics for all content
   * @param daysBack - Number of days to include in "recent" metrics (default: 30)
   */
  getOverviewStats(daysBack?: number): Promise<OverviewStats>;

  /**
   * Get detailed analytics for a specific content item
   * @param contentId - UUID of the content
   */
  getContentAnalytics(contentId: string): Promise<ContentAnalytics | null>;

  /**
   * Get click breakdown by platform (Facebook, X, etc.)
   */
  getClicksByPlatform(): Promise<Array<{ platform: string; clicks: number }>>;

  /**
   * Get engagement metrics (shares, comments, likes)
   */
  getEngagementMetrics(): Promise<{
    totalEngagements: number;
    byType: Array<{ type: string; count: number }>;
  }>;
}

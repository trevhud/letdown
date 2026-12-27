export interface TrendingTopic {
  id?: string;
  topic: string;
  source: string;
  source_url?: string | null;
  sentiment_bias?: 'left' | 'right' | 'neutral' | null;
  sentiment_score?: number | null;
  engagement_score?: number | null;
  contention_score?: number | null;
  contention_type?: string | null;
  is_debunked?: boolean | null;
  has_emotional_triggers?: boolean | null;
  has_absolutes?: boolean | null;
  has_us_vs_them?: boolean | null;
  fetched_at?: string | null;
  created_at?: string | null;
}

export type SourceType = 'rss' | 'api' | 'scraper';

export type SourceCategory =
  | 'fact-check'
  | 'partisan-left'
  | 'partisan-right'
  | 'conspiracy-left'
  | 'conspiracy-right'
  | 'conspiracy-libertarian'
  | 'social'
  | 'mainstream';

/**
 * Interface for all trending topic fetching services
 * Ensures consistent behavior across RSS feeds, APIs, and scrapers
 */
export interface ITrendingService {
  /**
   * Fetch trending topics from this source
   * @returns Array of trending topics with engagement scores
   */
  fetchTrending(): Promise<TrendingTopic[]>;

  /**
   * Get the name of this source (e.g., 'snopes', 'breitbart', 'reddit')
   * Used for logging and database tracking
   */
  getSourceName(): string;

  /**
   * Get the type of this source
   * Used for routing and configuration
   */
  getSourceType(): SourceType;

  /**
   * Get the category of this source
   * Used for weighting and filtering
   */
  getSourceCategory(): SourceCategory;
}

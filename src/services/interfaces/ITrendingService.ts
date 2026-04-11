import { Database } from '@/../supabase/types';

export type TrendingTopic =
  Database['public']['Tables']['trending_topics']['Insert'];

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

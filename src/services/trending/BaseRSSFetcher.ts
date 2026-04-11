import Parser from 'rss-parser';
import {
  TrendingTopic,
  SourceType,
  SourceCategory,
} from '@/services/interfaces/ITrendingService';

interface BaseRSSItem {
  title: string;
  link: string;
  pubDate: string;
  content?: string;
  contentSnippet?: string;
}

/**
 * Base class for RSS-based trending services
 * Reduces code duplication across partisan news fetchers
 */
export abstract class BaseRSSFetcher {
  protected parser: Parser;
  protected abstract rssUrl: string;
  protected abstract sourceName: string;
  protected abstract sourceCategory: SourceCategory;

  constructor() {
    this.parser = new Parser();
  }

  async fetchTrending(): Promise<TrendingTopic[]> {
    console.log(`Fetching from ${this.sourceName}...`);

    try {
      const feed = await this.parser.parseURL(this.rssUrl);
      const topics: TrendingTopic[] = [];

      for (const item of feed.items) {
        const rssItem = item as BaseRSSItem;

        // Clean up title
        const topic = this.cleanTitle(rssItem.title || '');

        if (!topic || this.isGenericTitle(topic)) {
          continue;
        }

        // Calculate engagement score
        const engagementScore = this.estimateEngagement(rssItem.pubDate);

        topics.push({
          topic,
          source: this.sourceName,
          source_url: rssItem.link || null,
          engagement_score: engagementScore,
          fetched_at: new Date().toISOString(),
          sentiment_bias: null,
          sentiment_score: null,
        });
      }

      console.log(`${this.sourceName}: ${topics.length} topics extracted`);
      return topics;
    } catch (error) {
      const err = error as Error;
      console.error(`Error fetching ${this.sourceName} RSS:`, err);
      return [];
    }
  }

  /**
   * Clean up RSS title - can be overridden by subclasses
   */
  protected cleanTitle(title: string): string {
    return title
      .replace(/\s*[-|]\s*[A-Z][a-z]+.*?$/, '') // Remove source attribution
      .trim()
      .substring(0, 200);
  }

  /**
   * Check if title is too generic - can be overridden
   */
  protected isGenericTitle(title: string): boolean {
    if (title.length < 20) {
      return true;
    }

    const generic = [
      /^watch$/i,
      /^read$/i,
      /^breaking$/i,
      /^live$/i,
      /^video$/i,
      /^opinion$/i,
    ];

    return generic.some(pattern => pattern.test(title));
  }

  /**
   * Estimate engagement based on recency
   */
  protected estimateEngagement(pubDate: string): number {
    const hoursAgo =
      (Date.now() - new Date(pubDate).getTime()) / (1000 * 60 * 60);

    // Base score: 150 for partisan sources (higher than mainstream)
    const baseScore = 150;
    const recencyBonus = Math.max(0, 100 - hoursAgo * 2);

    return Math.round(baseScore + recencyBonus);
  }

  getSourceName(): string {
    return this.sourceName;
  }

  getSourceType(): SourceType {
    return 'rss';
  }

  getSourceCategory(): SourceCategory {
    return this.sourceCategory;
  }
}

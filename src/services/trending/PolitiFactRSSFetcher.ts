import Parser from 'rss-parser';
import { injectable } from 'tsyringe';
import {
  ITrendingService,
  TrendingTopic,
  SourceType,
  SourceCategory,
} from '@/services/interfaces/ITrendingService';

interface PolitiFactRSSItem {
  title: string;
  link: string;
  pubDate: string;
  content?: string;
  contentSnippet?: string;
}

@injectable()
export class PolitiFactRSSFetcher implements ITrendingService {
  private parser: Parser;
  private rssUrl = 'https://www.politifact.com/rss/all/';

  constructor() {
    this.parser = new Parser();
  }

  /**
   * Fetch debunked claims from PolitiFact RSS feed
   * Strategy: Extract the claim being fact-checked (often in quotes)
   */
  async fetchTrending(): Promise<TrendingTopic[]> {
    console.log('Fetching from PolitiFact fact-checks...');

    try {
      const feed = await this.parser.parseURL(this.rssUrl);
      const topics: TrendingTopic[] = [];

      for (const item of feed.items) {
        const politifactItem = item as PolitiFactRSSItem;

        // PolitiFact titles often include the claim in quotes
        // Example: "Says 'Biden banned gas stoves'" - Rated False
        const claim = this.extractClaim(politifactItem.title || '');

        if (!claim) {
          continue;
        }

        // Calculate engagement score
        const engagementScore = this.estimateEngagement(politifactItem.pubDate);

        topics.push({
          topic: claim,
          source: 'politifact',
          engagement_score: engagementScore,
          fetched_at: new Date().toISOString(),
          sentiment_bias: null,
          sentiment_score: null,
        });
      }

      console.log(`PolitiFact: ${topics.length} fact-checks extracted`);
      return topics;
    } catch (error) {
      const err = error as Error;
      console.error('Error fetching PolitiFact RSS:', err);
      return [];
    }
  }

  /**
   * Extract claim from PolitiFact title
   * Handles formats like:
   * - "Says 'claim here'"
   * - "'claim here'" - Rating
   * - "claim here" (Rating: False)
   */
  private extractClaim(title: string): string {
    // Try to extract quoted content first
    const quoteMatch = title.match(/["""](.+?)["""]/);
    if (quoteMatch) {
      return this.cleanClaim(quoteMatch[1]);
    }

    // Try extracting before rating
    const ratingMatch = title.match(
      /^(.+?)\s*-\s*(True|False|Mostly|Pants on Fire|Half True)/i
    );
    if (ratingMatch) {
      return this.cleanClaim(ratingMatch[1]);
    }

    // Fallback: use full title, cleaned
    return this.cleanClaim(title);
  }

  /**
   * Clean up claim text
   */
  private cleanClaim(claim: string): string {
    const cleaned = claim
      .replace(/^Says?\s+/i, '') // Remove "Says" prefix
      .replace(/^["""]/, '') // Remove leading quote
      .replace(/["""]$/, '') // Remove trailing quote
      .replace(/\s*-\s*(True|False|Mostly|Pants on Fire|Half True).*$/i, '') // Remove rating
      .trim();

    // Skip if too short or generic
    if (cleaned.length < 20 || this.isGenericTitle(cleaned)) {
      return '';
    }

    return cleaned.substring(0, 200);
  }

  /**
   * Check if title is too generic
   */
  private isGenericTitle(title: string): boolean {
    const generic = [/^fact check$/i, /^claim$/i, /^rating$/i, /^statement$/i];

    return generic.some(pattern => pattern.test(title));
  }

  /**
   * Estimate engagement - PolitiFact checks viral claims
   */
  private estimateEngagement(pubDate: string): number {
    const hoursAgo =
      (Date.now() - new Date(pubDate).getTime()) / (1000 * 60 * 60);

    // Base score: 200 (high, since they only check viral claims)
    const baseScore = 200;
    const recencyBonus = Math.max(0, 100 - hoursAgo * 2);

    return Math.round(baseScore + recencyBonus);
  }

  getSourceName(): string {
    return 'politifact';
  }

  getSourceType(): SourceType {
    return 'rss';
  }

  getSourceCategory(): SourceCategory {
    return 'fact-check';
  }
}

import Parser from 'rss-parser';
import { injectable } from 'tsyringe';
import {
  ITrendingService,
  TrendingTopic,
  SourceType,
  SourceCategory,
} from '@/services/interfaces/ITrendingService';

interface SnopesRSSItem {
  title: string;
  link: string;
  pubDate: string;
  content?: string;
  contentSnippet?: string;
  categories?: string[];
}

@injectable()
export class SnopesRSSFetcher implements ITrendingService {
  private parser: Parser;
  private rssUrl = 'https://www.snopes.com/feed/';

  constructor() {
    this.parser = new Parser();
  }

  /**
   * Fetch debunked claims from Snopes RSS feed
   * Strategy: Extract the FALSE claim they're debunking, not the fact-check article itself
   */
  async fetchTrending(): Promise<TrendingTopic[]> {
    console.log('Fetching from Snopes fact-checks...');

    try {
      const feed = await this.parser.parseURL(this.rssUrl);
      const topics: TrendingTopic[] = [];

      for (const item of feed.items) {
        const snopesItem = item as SnopesRSSItem;

        // Extract the false claim from the title
        // Snopes titles often follow patterns like:
        // "Did Biden Ban Gas Stoves?" → We want "Biden Bans Gas Stoves"
        // "Fact Check: Was Trump Arrested?" → We want "Trump Arrested"
        const claim = this.extractClaim(snopesItem.title || '');

        if (!claim) {
          continue; // Skip if we can't extract a clear claim
        }

        // Calculate engagement score based on recency
        // Snopes fact-checks viral content, so if they're debunking it, it's already trending
        const engagementScore = this.estimateEngagement(snopesItem.pubDate);

        topics.push({
          topic: claim,
          source: 'snopes',
          engagement_score: engagementScore,
          fetched_at: new Date().toISOString(),
          // Mark as debunked since this came from fact-checker
          sentiment_bias: null, // Will be filled by TopicScoringService
          sentiment_score: null,
        });
      }

      console.log(`Snopes: ${topics.length} debunked claims extracted`);
      return topics;
    } catch (error) {
      const err = error as Error;
      console.error('Error fetching Snopes RSS:', err);
      return [];
    }
  }

  /**
   * Extract the false claim from Snopes fact-check title
   */
  private extractClaim(title: string): string {
    // Remove common Snopes prefixes
    let claim = title
      .replace(/^Fact Check:\s*/i, '')
      .replace(/^Did\s+/i, '')
      .replace(/^Is\s+/i, '')
      .replace(/^Was\s+/i, '')
      .replace(/^Were\s+/i, '')
      .replace(/^Has\s+/i, '')
      .replace(/^Have\s+/i, '')
      .replace(/^Does\s+/i, '')
      .replace(/^Do\s+/i, '')
      .replace(/^Can\s+/i, '')
      .replace(/^Will\s+/i, '')
      .replace(/\?$/, '') // Remove trailing question mark
      .trim();

    // If claim is too short or generic, skip it
    if (claim.length < 20 || this.isGenericTitle(claim)) {
      return '';
    }

    // Convert question format to statement format
    // "Biden ban gas stoves" → "Biden bans gas stoves"
    // "Trump arrested" → "Trump arrested" (already statement)
    claim = this.questionToStatement(claim);

    return claim.substring(0, 200); // Limit length
  }

  /**
   * Check if title is too generic to be useful
   */
  private isGenericTitle(title: string): boolean {
    const generic = [
      /^claim$/i,
      /^fact check$/i,
      /^true or false$/i,
      /^rating$/i,
    ];

    return generic.some(pattern => pattern.test(title));
  }

  /**
   * Convert question format to statement format
   * This is a simple heuristic - AI will refine it later
   */
  private questionToStatement(question: string): string {
    // Simple conversion: just return as-is
    // The provocative headline generator will handle making it clickbaity
    return question;
  }

  /**
   * Estimate engagement based on recency
   * Snopes only debunks viral content, so recent = highly viral
   */
  private estimateEngagement(pubDate: string): number {
    const hoursAgo =
      (Date.now() - new Date(pubDate).getTime()) / (1000 * 60 * 60);

    // Snopes debunking = already viral
    // Recent debunks = currently trending
    // Base: 200 (higher than Reddit/NewsAPI)
    const baseScore = 200;
    const recencyBonus = Math.max(0, 100 - hoursAgo * 2);

    return Math.round(baseScore + recencyBonus);
  }

  getSourceName(): string {
    return 'snopes';
  }

  getSourceType(): SourceType {
    return 'rss';
  }

  getSourceCategory(): SourceCategory {
    return 'fact-check';
  }
}

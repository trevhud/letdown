import Parser from 'rss-parser';
import { injectable } from 'tsyringe';
import {
  ITrendingService,
  TrendingTopic,
  SourceType,
  SourceCategory,
} from '@/services/interfaces/ITrendingService';

interface FactCheckOrgRSSItem {
  title: string;
  link: string;
  pubDate: string;
  content?: string;
  contentSnippet?: string;
}

@injectable()
export class FactCheckOrgRSSFetcher implements ITrendingService {
  private parser: Parser;
  private rssUrl = 'https://www.factcheck.org/feed/';

  constructor() {
    this.parser = new Parser();
  }

  /**
   * Fetch debunked claims from FactCheck.org RSS feed
   */
  async fetchTrending(): Promise<TrendingTopic[]> {
    console.log('Fetching from FactCheck.org fact-checks...');

    try {
      const feed = await this.parser.parseURL(this.rssUrl);
      const topics: TrendingTopic[] = [];

      for (const item of feed.items) {
        const factCheckItem = item as FactCheckOrgRSSItem;

        // FactCheck.org titles are often descriptive of the false claim
        // Example: "Biden Didn't Ban Gas Stoves" → implies claim "Biden Bans Gas Stoves"
        // "Trump's False Claim About..." → extract the claim
        const claim = this.extractClaim(factCheckItem.title || '');

        if (!claim) {
          continue;
        }

        const engagementScore = this.estimateEngagement(factCheckItem.pubDate);

        topics.push({
          topic: claim,
          source: 'factcheck-org',
          engagement_score: engagementScore,
          fetched_at: new Date().toISOString(),
          sentiment_bias: null,
          sentiment_score: null,
        });
      }

      console.log(`FactCheck.org: ${topics.length} fact-checks extracted`);
      return topics;
    } catch (error) {
      const err = error as Error;
      console.error('Error fetching FactCheck.org RSS:', err);
      return [];
    }
  }

  /**
   * Extract claim from FactCheck.org title
   * FactCheck.org often uses negation ("didn't", "false claim")
   * We want to extract the claim itself
   */
  private extractClaim(title: string): string {
    let claim = title;

    // Handle "X Didn't Y" format → extract "X Y" as the claim
    const didntMatch = title.match(
      /^(.+?)\s+(didn't|did not|doesn't|does not|hasn't|has not|isn't|is not|wasn't|was not|weren't|were not)\s+(.+)$/i
    );
    if (didntMatch) {
      // "Biden didn't ban gas stoves" → "Biden bans gas stoves"
      claim = `${didntMatch[1]} ${this.negationToPositive(didntMatch[2])} ${didntMatch[3]}`;
    }

    // Handle "X's False Claim About Y" → extract "Y"
    const falseClaimMatch = title.match(
      /^.+?['']s\s+(false|misleading|wrong|incorrect)\s+claim\s+about\s+(.+)$/i
    );
    if (falseClaimMatch) {
      claim = falseClaimMatch[2];
    }

    // Handle "No, X" format → extract "X" as claim
    const noMatch = title.match(/^no,\s+(.+)$/i);
    if (noMatch) {
      claim = noMatch[1];
    }

    // Clean up
    claim = this.cleanClaim(claim);

    // Skip if too short or generic
    if (claim.length < 20 || this.isGenericTitle(claim)) {
      return '';
    }

    return claim.substring(0, 200);
  }

  /**
   * Convert negation to positive verb form
   */
  private negationToPositive(negation: string): string {
    const map: Record<string, string> = {
      "didn't": 'did',
      'did not': 'did',
      "doesn't": 'does',
      'does not': 'does',
      "hasn't": 'has',
      'has not': 'has',
      "isn't": 'is',
      'is not': 'is',
      "wasn't": 'was',
      'was not': 'was',
      "weren't": 'were',
      'were not': 'were',
    };

    return map[negation.toLowerCase()] || '';
  }

  /**
   * Clean up claim text
   */
  private cleanClaim(claim: string): string {
    return claim
      .replace(/^(the\s+)?fact check:\s*/i, '')
      .replace(/^debunk(ed)?:\s*/i, '')
      .replace(/^false:\s*/i, '')
      .trim();
  }

  /**
   * Check if title is too generic
   */
  private isGenericTitle(title: string): boolean {
    const generic = [/^fact check$/i, /^claim$/i, /^false$/i, /^debunked$/i];

    return generic.some(pattern => pattern.test(title));
  }

  /**
   * Estimate engagement - FactCheck.org checks viral claims
   */
  private estimateEngagement(pubDate: string): number {
    const hoursAgo =
      (Date.now() - new Date(pubDate).getTime()) / (1000 * 60 * 60);

    // Base score: 200
    const baseScore = 200;
    const recencyBonus = Math.max(0, 100 - hoursAgo * 2);

    return Math.round(baseScore + recencyBonus);
  }

  getSourceName(): string {
    return 'factcheck-org';
  }

  getSourceType(): SourceType {
    return 'rss';
  }

  getSourceCategory(): SourceCategory {
    return 'fact-check';
  }
}

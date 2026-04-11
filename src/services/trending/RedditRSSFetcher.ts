import Parser from 'rss-parser';
import { injectable } from 'tsyringe';
import { CONFIG } from '@/config/constants';
import {
  ITrendingService,
  TrendingTopic,
  SourceType,
  SourceCategory,
} from '@/services/interfaces/ITrendingService';

interface RedditRSSItem {
  title: string;
  link: string;
  pubDate: string;
  content?: string;
  contentSnippet?: string;
}

@injectable()
export class RedditRSSFetcher implements ITrendingService {
  private parser: Parser;

  constructor() {
    this.parser = new Parser();
  }

  /**
   * Fetch trending topics from configured subreddits
   */
  async fetchTrending(): Promise<TrendingTopic[]> {
    const topics: TrendingTopic[] = [];

    console.log(
      `Fetching from ${CONFIG.TRENDING.reddit.subreddits.length} subreddits...`
    );

    for (const subreddit of CONFIG.TRENDING.reddit.subreddits) {
      try {
        const subredditTopics = await this.fetchFromSubreddit(subreddit);
        console.log(
          `r/${subreddit}: ${subredditTopics.length} topics (min upvotes: ${CONFIG.TRENDING.reddit.minUpvotes})`
        );
        topics.push(...subredditTopics);
      } catch (error) {
        console.error(`Error fetching from r/${subreddit}:`, error);
      }
    }

    return topics;
  }

  private async fetchFromSubreddit(
    subreddit: string
  ): Promise<TrendingTopic[]> {
    const rssUrl = `https://www.reddit.com/r/${subreddit}/.rss`;

    try {
      const feed = await this.parser.parseURL(rssUrl);
      const topics: TrendingTopic[] = [];

      for (const item of feed.items) {
        // Extract engagement from Reddit RSS (upvotes are in the title or content)
        const upvotes = this.extractUpvotes(item as RedditRSSItem);
        const comments = this.extractComments(item as RedditRSSItem);

        // Calculate engagement score: upvotes + (comments * 2)
        const engagementScore = upvotes + comments * 2;

        // Filter by minimum upvotes
        if (upvotes < CONFIG.TRENDING.reddit.minUpvotes) {
          continue;
        }

        // Extract clean topic from title
        const topic = this.cleanTitle(item.title || '');

        topics.push({
          topic,
          source: `reddit-${subreddit}`,
          engagement_score: engagementScore,
          fetched_at: new Date().toISOString(),
          // Will be filled by scoring service
          sentiment_bias: null,
          sentiment_score: null,
        });
      }

      return topics;
    } catch (error) {
      const err = error as Error;
      console.error(`Error parsing RSS from r/${subreddit}:`, err);
      return [];
    }
  }

  private extractUpvotes(item: RedditRSSItem): number {
    // Reddit RSS format: "X upvotes" or "X points" in content
    const content = item.contentSnippet || item.content || '';
    const upvoteMatch = content.match(/(\d+)\s+(upvotes?|points?)/i);
    return upvoteMatch ? parseInt(upvoteMatch[1], 10) : 0;
  }

  private extractComments(item: RedditRSSItem): number {
    // Reddit RSS format: "X comments" in content
    const content = item.contentSnippet || item.content || '';
    const commentMatch = content.match(/(\d+)\s+comments?/i);
    return commentMatch ? parseInt(commentMatch[1], 10) : 0;
  }

  private cleanTitle(title: string): string {
    // Remove common Reddit prefixes and formatting
    return title
      .replace(/^\[.*?\]\s*/, '') // Remove [tags]
      .replace(/^r\/\w+\s*-\s*/, '') // Remove r/subreddit -
      .trim()
      .substring(0, 200); // Limit length
  }

  getSourceName(): string {
    return 'reddit';
  }

  getSourceType(): SourceType {
    return 'rss';
  }

  getSourceCategory(): SourceCategory {
    return 'social';
  }
}

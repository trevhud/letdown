import { injectable } from 'tsyringe';
import { CONFIG } from '@/config/constants';
import {
  ITrendingService,
  TrendingTopic,
  SourceType,
  SourceCategory,
} from '@/services/interfaces/ITrendingService';

interface NewsAPIArticle {
  title: string;
  description: string;
  url: string;
  publishedAt: string;
  source: {
    id: string | null;
    name: string;
  };
}

interface NewsAPIResponse {
  status: string;
  totalResults: number;
  articles: NewsAPIArticle[];
}

@injectable()
export class NewsAPIFetcher implements ITrendingService {
  private apiKey: string;
  private baseUrl = 'https://newsapi.org/v2';

  constructor() {
    this.apiKey = process.env.NEWSAPI_KEY || '';
    if (!this.apiKey) {
      console.warn('NEWSAPI_KEY not set - NewsAPI fetcher will not work');
    }
  }

  /**
   * Fetch top headlines from NewsAPI
   */
  async fetchTrending(): Promise<TrendingTopic[]> {
    if (!this.apiKey) {
      console.error('NEWSAPI_KEY not configured');
      return [];
    }

    const topics: TrendingTopic[] = [];

    for (const category of CONFIG.TRENDING.newsapi.categories) {
      try {
        const categoryTopics = await this.fetchByCategory(category);
        topics.push(...categoryTopics);
      } catch (error) {
        console.error(`Error fetching NewsAPI category ${category}:`, error);
      }
    }

    return topics;
  }

  private async fetchByCategory(category: string): Promise<TrendingTopic[]> {
    const url = new URL(`${this.baseUrl}/top-headlines`);
    url.searchParams.set('country', CONFIG.TRENDING.newsapi.country);
    url.searchParams.set('category', category);
    url.searchParams.set(
      'pageSize',
      CONFIG.TRENDING.newsapi.pageSize.toString()
    );
    url.searchParams.set('apiKey', this.apiKey);

    try {
      const response = await fetch(url.toString());

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`NewsAPI error: ${error}`);
      }

      const data: NewsAPIResponse = await response.json();

      if (data.status !== 'ok') {
        throw new Error(`NewsAPI returned status: ${data.status}`);
      }

      return data.articles.map(article => ({
        topic: this.cleanTitle(article.title),
        source: `newsapi-${category}`,
        source_url: article.url || null,
        engagement_score: this.estimateEngagement(article),
        fetched_at: new Date().toISOString(),
        // Will be filled by scoring service
        sentiment_bias: null,
        sentiment_score: null,
      }));
    } catch (error) {
      const err = error as Error;
      console.error(`Error parsing NewsAPI response for ${category}:`, err);
      return [];
    }
  }

  private cleanTitle(title: string): string {
    // Remove source attribution like " - CNN" or " | Fox News"
    return title
      .replace(/\s*[-|]\s*[A-Z][a-z]+.*?$/, '')
      .trim()
      .substring(0, 200); // Limit length
  }

  private estimateEngagement(article: NewsAPIArticle): number {
    // Since NewsAPI doesn't provide engagement metrics, estimate based on:
    // - Recency (newer = higher score)
    // - Source credibility

    const hoursAgo =
      (Date.now() - new Date(article.publishedAt).getTime()) / (1000 * 60 * 60);

    // Base score: 100 for brand new, decays slowly over 48 hours
    // Even 48-hour-old news gets 50 points minimum
    const recencyScore = Math.max(50, 100 - hoursAgo * 1);

    return Math.round(recencyScore);
  }

  getSourceName(): string {
    return 'newsapi';
  }

  getSourceType(): SourceType {
    return 'api';
  }

  getSourceCategory(): SourceCategory {
    return 'mainstream';
  }
}

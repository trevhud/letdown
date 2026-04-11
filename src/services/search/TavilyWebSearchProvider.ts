import { injectable } from 'tsyringe';
import type { IWebSearchProvider } from '../interfaces/IWebSearchProvider';
import type { WebSearchConfig } from '@/types/web-search';

interface TavilySearchResult {
  url: string;
  title: string;
  content: string;
  score: number;
}

interface TavilySearchResponse {
  results: TavilySearchResult[];
}

@injectable()
export class TavilyWebSearchProvider implements IWebSearchProvider {
  private config: WebSearchConfig;
  private apiKey: string;

  constructor(config: WebSearchConfig) {
    this.config = config;
    this.apiKey = process.env.TAVILY_API_KEY || '';

    if (!this.apiKey) {
      throw new Error('TAVILY_API_KEY environment variable is required');
    }
  }

  // Tavily doesn't use Vercel AI SDK tools, so this returns a placeholder
  getTool() {
    return null;
  }

  /**
   * Perform web search using Tavily API directly
   */
  async search(
    query: string,
    domains?: string[]
  ): Promise<{ text: string; sources: Array<{ url: string; title: string }> }> {
    try {
      const includeDomains = domains || this.config.allowedDomains || [];

      const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          api_key: this.apiKey,
          query,
          search_depth: 'advanced',
          include_domains: includeDomains,
          max_results: 10,
        }),
      });

      if (!response.ok) {
        throw new Error(
          `Tavily API error: ${response.status} ${response.statusText}`
        );
      }

      const data = (await response.json()) as TavilySearchResponse;

      if (!data.results || data.results.length === 0) {
        return { text: 'No results found', sources: [] };
      }

      // Format results as text (similar to how Anthropic returns web search results)
      const text = data.results
        .map(
          (result, idx) =>
            `[${idx + 1}] ${result.title}\nURL: ${result.url}\n${result.content}\n`
        )
        .join('\n');

      // Extract sources
      const sources = data.results.map(result => ({
        url: result.url,
        title: result.title,
      }));

      return { text, sources };
    } catch (error) {
      const err = error as Error;
      console.error('[TavilyWebSearchProvider] Search failed:', err.message);
      throw error;
    }
  }

  getMetadata(providerMetadata: unknown) {
    // Tavily doesn't use provider metadata in the same way
    return {
      sources: [],
    };
  }
}

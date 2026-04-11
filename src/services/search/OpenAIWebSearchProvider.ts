import { openai } from '@ai-sdk/openai';
import { injectable } from 'tsyringe';
import type { IWebSearchProvider } from '../interfaces/IWebSearchProvider';
import type { WebSearchConfig } from '@/types/web-search';

@injectable()
export class OpenAIWebSearchProvider implements IWebSearchProvider {
  private config: WebSearchConfig;

  constructor(config: WebSearchConfig) {
    this.config = config;
  }

  getTool() {
    return openai.tools.webSearch({
      ...(this.config.searchContextSize && {
        searchContextSize: this.config.searchContextSize,
      }),
      ...(this.config.userLocation && {
        userLocation: {
          ...this.config.userLocation,
          type: 'approximate' as const,
        },
      }),
    });
  }

  getMetadata(providerMetadata: unknown) {
    // OpenAI web search metadata structure (update when documented)
    const openaiMetadata = providerMetadata as {
      openai?: {
        sources?: Array<{ url: string; title?: string }>;
      };
    };

    return {
      sources: openaiMetadata?.openai?.sources,
    };
  }
}

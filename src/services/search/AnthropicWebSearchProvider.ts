import { anthropic } from '@ai-sdk/anthropic';
import { injectable } from 'tsyringe';
import type { IWebSearchProvider } from '../interfaces/IWebSearchProvider';
import type { WebSearchConfig } from '@/types/web-search';

@injectable()
export class AnthropicWebSearchProvider implements IWebSearchProvider {
  private config: WebSearchConfig;

  constructor(config: WebSearchConfig) {
    this.config = config;
  }

  getTool() {
    return anthropic.tools.webSearch_20250305({
      maxUses: this.config.maxUses ?? 1,
      ...(this.config.allowedDomains &&
        this.config.allowedDomains.length > 0 && {
          allowedDomains: [...this.config.allowedDomains],
        }),
      ...(this.config.blockedDomains &&
        this.config.blockedDomains.length > 0 && {
          blockedDomains: [...this.config.blockedDomains],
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
    const anthropicMetadata = providerMetadata as {
      anthropic?: {
        webSearchMetadata?: {
          searchQueries?: string[];
          sources?: Array<{ url: string; title?: string }>;
        };
      };
    };

    return {
      searchQueries:
        anthropicMetadata?.anthropic?.webSearchMetadata?.searchQueries,
      sources: anthropicMetadata?.anthropic?.webSearchMetadata?.sources,
    };
  }
}

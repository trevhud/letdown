import { google } from '@ai-sdk/google';
import { injectable } from 'tsyringe';
import type { IWebSearchProvider } from '../interfaces/IWebSearchProvider';
import type { WebSearchConfig } from '@/types/web-search';

@injectable()
export class GoogleWebSearchProvider implements IWebSearchProvider {
  private config: WebSearchConfig;

  constructor(config: WebSearchConfig) {
    this.config = config;
  }

  getTool() {
    return google.tools.googleSearch({});
  }

  getMetadata(providerMetadata: unknown) {
    const googleMetadata = providerMetadata as {
      google?: {
        groundingMetadata?: {
          webSearchQueries?: string[];
          groundingSupports?: unknown[];
        };
      };
    };

    return {
      searchQueries:
        googleMetadata?.google?.groundingMetadata?.webSearchQueries,
      groundingSupports:
        googleMetadata?.google?.groundingMetadata?.groundingSupports,
    };
  }
}

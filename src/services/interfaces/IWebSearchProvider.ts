/**
 * Interface for web search providers
 * Allows swapping between Anthropic, Google Gemini, OpenAI, or custom search APIs
 */
export interface IWebSearchProvider {
  /**
   * Get the AI SDK tool configuration for this provider
   * Returns the tool object to be passed to generateObject/generateText
   * Returns null for providers that use direct API calls (like Tavily)
   */
  getTool(): unknown;

  /**
   * Perform web search directly (for providers that don't use AI SDK tools)
   * Returns formatted text and sources
   */
  search?(
    query: string,
    domains?: string[]
  ): Promise<{
    text: string;
    sources: Array<{ url: string; title: string }>;
  }>;

  /**
   * Get provider-specific metadata (optional)
   * Used for accessing grounding metadata, search queries, etc.
   */
  getMetadata?(providerMetadata: unknown): {
    searchQueries?: string[];
    groundingSupports?: unknown[];
    sources?: Array<{
      url: string;
      title?: string;
    }>;
  };
}

/**
 * Configuration for web search providers
 */
export interface WebSearchConfig {
  provider: 'anthropic' | 'google' | 'openai' | 'none';
  enabled: boolean;

  // Common settings
  maxUses?: number;

  // Domain filtering (Anthropic only)
  allowedDomains?: string[];
  blockedDomains?: string[];

  // Location-based search
  userLocation?: {
    type: 'approximate' | 'precise';
    country?: string;
    region?: string;
    city?: string;
    timezone?: string;
  };

  // OpenAI-specific
  searchContextSize?: 'low' | 'medium' | 'high';
}

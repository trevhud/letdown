/**
 * Configuration for web search providers
 */
export interface WebSearchConfig {
  provider: 'anthropic' | 'google' | 'openai' | 'tavily' | 'none';
  enabled: boolean;

  // Common settings
  maxUses?: number;

  // Multi-provider domain mapping
  anthropicDomains?: readonly string[]; // Domains accessible by Anthropic
  tavilyDomains?: readonly string[]; // Domains for Tavily fallback

  // Combined allowed domains
  allowedDomains?: readonly string[];
  blockedDomains?: readonly string[];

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

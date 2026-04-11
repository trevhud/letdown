import { generateText, generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';
import { inject, injectable } from 'tsyringe';
import { IWebSearchProvider } from '../interfaces/IWebSearchProvider';
import { CONFIG } from '@/config/constants';
import {
  buildContentPrompt,
  buildImagePrompt,
  validateSources as validateSourceURLs,
  type Source,
} from '@/lib/content-generation-shared';
import {
  validateGeneratedContent,
  validateSources as validateSourceFormat,
} from '@/lib/validation-shared';
import {
  ErrorMessages,
  ProcessingStage,
  logError,
} from '@/lib/error-handling-shared';

// Zod schema for structured AI output
const contentSchema = z.object({
  headline: z
    .string()
    .describe('Provocative clickbait headline (max 15 words)'),
  slug: z
    .string()
    .describe(
      'URL-safe slug (e.g., "you-wont-believe-what-biden-just-banned")'
    ),
  explainer_text: z
    .string()
    .describe('Balanced, factual explanation (200-300 words)'),
  manipulation_tactics: z
    .array(z.string())
    .describe('List of manipulation tactics this headline uses'),
  sources: z
    .array(
      z.object({
        title: z.string(),
        url: z.string().url(),
        source: z
          .string()
          .describe(
            'Source organization (e.g., "Reuters", "AP News", "FactCheck.org")'
          ),
        credibility: z.enum(['high', 'medium', 'low']),
      })
    )
    .describe('Relevant fact-checking sources from web search'),
  image_strategy: z
    .enum(['wikimedia', 'ai-generated'])
    .describe(
      'Whether to use a real photo from Wikimedia Commons or generate an AI image'
    ),
  person_mentioned: z
    .string()
    .nullable()
    .describe(
      'Full name of specific public figure/politician mentioned in headline, or null if none'
    ),
  image_prompt: z
    .string()
    .describe(
      'Dramatic, sensationalist image prompt that looks like clickbait fake news - use emotional visuals, dramatic lighting, urgent imagery'
    ),
});

@injectable()
export class VercelAIContentGenerator {
  constructor(
    @inject('WebSearchProvider')
    private webSearchProvider: IWebSearchProvider | null,
    @inject('TavilyWebSearchProvider')
    private tavilyProvider: IWebSearchProvider | null
  ) {}
  /**
   * Generate an image prompt based on headline, sentiment, and manipulation tactics
   * Uses shared utility for consistency with Edge Function
   */
  async generateImagePrompt(
    headline: string,
    sentiment: 'left' | 'right' | 'neutral',
    manipulationTactics?: string[]
  ): Promise<string> {
    const prompt = buildImagePrompt(headline, sentiment, manipulationTactics);

    const { text } = await generateText({
      model: anthropic(CONFIG.AI.activeModel.model),
      prompt,
      temperature: CONFIG.AI.temperature,
    });

    return text.trim();
  }

  async generateContent(
    topic: string,
    sentiment: 'left' | 'right' | 'neutral'
  ) {
    // Web search is REQUIRED for credible sources - fail hard if not available
    if (
      !CONFIG.AI.webSearch.enabled ||
      (!this.webSearchProvider && !this.tavilyProvider)
    ) {
      throw new Error(
        'Web search is required for generating content with credible sources. Enable CONFIG.AI.webSearch.enabled and ensure web search providers are registered.'
      );
    }

    console.log(
      '[VercelAIContentGenerator] Starting multi-provider web search for topic:',
      topic
    );

    // Step 1: Multi-provider search strategy for 100% domain coverage
    let searchText = '';
    const allSources: Array<{ url: string; title: string }> = [];

    // Search with Anthropic first (domains it can access)
    if (
      this.webSearchProvider &&
      CONFIG.AI.webSearch.anthropicDomains &&
      CONFIG.AI.webSearch.anthropicDomains.length > 0
    ) {
      console.log(
        '[WebSearch] Searching Anthropic domains:',
        CONFIG.AI.webSearch.anthropicDomains.join(', ')
      );

      const searchPrompt = `You need to research a topic for creating educational content about media literacy and manipulation tactics.

The trending topic that inspired this: "${topic}"

Your task: Research the underlying story, issues, or events related to this topic. Don't just search for the exact phrase - think about what the real story might be about and search for factual information, context, and fact-checking articles. Focus on finding credible sources from fact-checking organizations.

Be creative in your search - look for related news, debunked claims, or the actual events that might have inspired this headline.`;

      try {
        const anthropicResult = await generateText({
          model: anthropic(CONFIG.AI.activeModel.model),
          prompt: searchPrompt,
          tools: {
            // @ts-expect-error - Vercel AI SDK types are too strict for web search tools
            web_search: this.webSearchProvider.getTool(),
          },
          maxSteps: 3,
        });

        if (
          anthropicResult.toolResults &&
          anthropicResult.toolResults.length > 0
        ) {
          console.log(
            '[WebSearch] Anthropic found',
            anthropicResult.toolResults.length,
            'results'
          );
          searchText += anthropicResult.text + '\n\n';
        }
      } catch (error) {
        const err = error as Error;
        console.warn('[WebSearch] Anthropic search failed:', err.message);
      }
    }

    // Search with Tavily for domains Anthropic can't access
    if (
      this.tavilyProvider &&
      CONFIG.AI.webSearch.tavilyDomains &&
      CONFIG.AI.webSearch.tavilyDomains.length > 0
    ) {
      console.log(
        '[WebSearch] Searching Tavily domains:',
        CONFIG.AI.webSearch.tavilyDomains.join(', ')
      );

      try {
        // Extract key terms from topic for more intelligent searching
        // Tavily doesn't have AI interpretation, so we do basic keyword extraction
        const searchQuery = `${topic} fact check news context`;

        const tavilyResult = await this.tavilyProvider.search!(searchQuery, [
          ...(CONFIG.AI.webSearch.tavilyDomains || []),
        ]);

        if (tavilyResult.sources.length > 0) {
          console.log(
            '[WebSearch] Tavily found',
            tavilyResult.sources.length,
            'results'
          );
          searchText += tavilyResult.text + '\n\n';
          allSources.push(...tavilyResult.sources);
        }
      } catch (error) {
        const err = error as Error;
        console.warn('[WebSearch] Tavily search failed:', err.message);
      }
    }

    // Verify we got search results from at least one provider
    if (!searchText || searchText.trim().length === 0) {
      throw new Error(
        'Web search failed to return any results from all providers. Cannot generate content without credible sources.'
      );
    }

    console.log(
      '[WebSearch] Combined search completed with results from both providers'
    );
    console.log('[WebSearch] Total sources found:', allSources.length);

    // Convert allSources to Source[] format for shared utility
    const sources: Source[] = allSources.map(s => ({
      title: s.title,
      url: s.url,
      source: new URL(s.url).hostname.replace('www.', ''),
      credibility: 'high' as const,
    }));

    // Use shared prompt builder for consistency
    const prompt = buildContentPrompt({
      topic,
      sentiment,
      sources,
      searchContext: searchText,
    });

    // Now use generateObject for structured output (without tools, since JSON mode doesn't support them)
    const { object } = await generateObject({
      model: anthropic(CONFIG.AI.activeModel.model),
      schema: contentSchema,
      prompt,
      temperature: CONFIG.AI.temperature,
    });

    // Validate source format (URLs, titles, etc.)
    const sourceFormatValidation = validateSourceFormat(object.sources);
    if (!sourceFormatValidation.valid) {
      const error = new Error(
        `${ErrorMessages.VALIDATION_INVALID_URLS}: ${sourceFormatValidation.errors.join(', ')}`
      );
      logError(ProcessingStage.VALIDATION, error, {
        topic,
        sentiment,
        errors: sourceFormatValidation.errors,
      });
      throw error;
    }

    // Validate that AI only used URLs from our search results (prevent hallucination)
    // Use shared validation function for consistency with Edge Function
    const urlValidation = validateSourceURLs(object.sources, sources);
    if (!urlValidation.valid) {
      const error = new Error(ErrorMessages.AI_HALLUCINATION);
      logError(ProcessingStage.VALIDATION, error, {
        topic,
        sentiment,
        hallucinatedUrls: urlValidation.invalidSources.map(s => s.url),
      });
      throw error;
    }

    // Validate full content structure
    const contentValidation = validateGeneratedContent(object);
    if (!contentValidation.valid) {
      const error = new Error(
        `${ErrorMessages.AI_VALIDATION_FAILED}: ${contentValidation.errors.join(', ')}`
      );
      logError(ProcessingStage.VALIDATION, error, {
        topic,
        sentiment,
        errors: contentValidation.errors,
      });
      throw error;
    }

    console.log(
      '[VercelAIContentGenerator] ✓ Content generated and validated with',
      object.sources.length,
      'sources'
    );

    return object;
  }

  // Legacy methods for backward compatibility
  async generateHeadline(
    topic: string,
    sentiment: 'left' | 'right'
  ): Promise<string> {
    const content = await this.generateContent(topic, sentiment);
    return content.headline;
  }

  async generateExplainer(topic: string): Promise<string> {
    const content = await this.generateContent(topic, 'neutral');
    return content.explainer_text;
  }
}

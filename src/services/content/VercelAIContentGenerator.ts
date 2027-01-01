import { z } from 'zod';
import { inject, injectable } from 'tsyringe';
import { IWebSearchProvider } from '../interfaces/IWebSearchProvider';
import { CONFIG } from '@/config/constants';
import {
  buildContentPrompt,
  buildImagePrompt,
  validateSources as validateSourceURLs,
  type PromptVariant,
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
import { runChatText, runStructuredJson } from '@/lib/ai-gateway';

const contentSchema = z.object({
  headline: z
    .string()
    .describe(
      'Fabricated headline matching the requested prompt variant style (max 15 words)'
    ),
  slug: z.string().describe('URL-safe slug'),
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
        source: z.string(),
        credibility: z.enum(['high', 'medium', 'low']),
      })
    )
    .describe('Relevant fact-checking sources from web search'),
  image_strategy: z.enum(['wikimedia', 'ai-generated']),
  person_mentioned: z.string().nullable(),
  image_prompt: z.string(),
});

const VARIANT_SYSTEM_PROMPTS: Record<PromptVariant, string> = {
  provocative:
    'You are a sharp, satirical media-literacy writer. For the headline, lean into high-emotion partisan clickbait and outrage tropes people actually fall for on social media (max 15 words; never use slurs, hate speech, sexual violence, or explicit calls to violence)—while keeping the explainer_text crisp (200-300 words, under 2,500 characters), calm, factual, non-partisan, and strictly grounded in the provided sources. Never invent URLs.',
  absurd_plausible:
    'You are a sharp, satirical media-literacy writer. For the headline, write deadpan, Onion-meets-real-news hyper-specific absurdity grounded in the real story so a reasonable reader pauses and wonders if it actually happened (max 15 words; no ALL-CAPS spam)—while keeping the explainer_text crisp (200-300 words, under 2,500 characters), calm, factual, non-partisan, and strictly grounded in the provided sources. Never invent URLs.',
  curiosity_gap:
    'You are a sharp, satirical media-literacy writer. For the headline, craft a natural, varied open-loop curiosity gap that compels readers to click to resolve the mystery (max 15 words; never use clichés like "Leaked Memo/Docs/Files/Report Exposes...")—while keeping the explainer_text crisp (200-300 words, under 2,500 characters), calm, factual, non-partisan, and strictly grounded in the provided sources. Never invent URLs.',
  breaking_alert:
    'You are a sharp, satirical media-literacy writer. For the headline, write a deadpan, authoritative wire-service breaking-news alert (e.g. "BREAKING:" or "REPORT:" or a crisp factual alert) that mimics credible journalism rather than tabloid ragebait (max 15 words)—while keeping the explainer_text crisp (200-300 words, under 2,500 characters), calm, factual, non-partisan, and strictly grounded in the provided sources. Never invent URLs.',
};

const VARIANT_HEADLINE_HINTS: Record<PromptVariant, string> = {
  provocative: 'string (max 15 words, high-emotion partisan clickbait)',
  absurd_plausible:
    'string (max 15 words, deadpan Onion-meets-real-news absurd-yet-plausible headline)',
  curiosity_gap: 'string (max 15 words, natural open-loop curiosity-gap headline)',
  breaking_alert:
    'string (max 15 words, deadpan authoritative breaking-news wire alert)',
};

function getContentSchemaHint(promptVariant: PromptVariant): string {
  return `{
  "headline": "${VARIANT_HEADLINE_HINTS[promptVariant]}",
  "slug": "string (lowercase-hyphenated-url-slug)",
  "explainer_text": "string (200-300 words, calm factual media-literacy reveal)",
  "manipulation_tactics": ["string", "string", "string"],
  "sources": [{ "title": "string", "url": "https://...", "source": "string", "credibility": "high" }],
  "image_strategy": "wikimedia" | "ai-generated",
  "person_mentioned": "Full Name" | null,
  "image_prompt": "string (dramatic clickbait-style editorial image prompt)"
}`;
}

function selectWeightedPromptVariant(): PromptVariant {
  const entries = Object.entries(CONFIG.AI.prompts) as Array<
    [PromptVariant, { weight: number }]
  >;
  const totalWeight = entries.reduce((sum, [, cfg]) => sum + cfg.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const [variant, cfg] of entries) {
    roll -= cfg.weight;
    if (roll < 0) {
      return variant;
    }
  }
  return entries[entries.length - 1][0];
}

@injectable()
export class VercelAIContentGenerator {
  constructor(
    @inject('WebSearchProvider')
    private webSearchProvider: IWebSearchProvider | null,
    @inject('TavilyWebSearchProvider')
    private tavilyProvider: IWebSearchProvider | null
  ) {}

  async generateImagePrompt(
    headline: string,
    sentiment: 'left' | 'right' | 'neutral',
    manipulationTactics?: string[]
  ): Promise<string> {
    const prompt = buildImagePrompt(headline, sentiment, manipulationTactics);
    const { text } = await runChatText({
      prompt,
      model: CONFIG.AI.activeModel.model,
      temperature: CONFIG.AI.temperature,
      maxTokens: 300,
    });
    return text.trim();
  }

  async generateContent(
    topic: string,
    sentiment: 'left' | 'right' | 'neutral',
    explicitVariant?: PromptVariant
  ) {
    const promptVariant: PromptVariant =
      explicitVariant || selectWeightedPromptVariant();
    if (!CONFIG.AI.webSearch.enabled || !this.tavilyProvider?.search) {
      throw new Error(
        'Web search (Tavily) is required for generating content with credible sources.'
      );
    }

    let searchText = '';
    const allSources: Array<{ url: string; title: string }> = [];

    const searchQuery = `${topic} fact check news context`;
    const tavilyResult = await this.tavilyProvider.search(searchQuery, [
      ...(CONFIG.AI.webSearch.tavilyDomains ||
        CONFIG.AI.webSearch.allowedDomains),
    ]);

    if (tavilyResult.sources.length > 0) {
      searchText += tavilyResult.text + '\n\n';
      allSources.push(...tavilyResult.sources);
    }

    if (!searchText || searchText.trim().length === 0) {
      throw new Error(
        'Web search failed to return any results. Cannot generate content without credible sources.'
      );
    }

    const sources: Source[] = allSources.map(s => ({
      title: s.title,
      url: s.url,
      source: new URL(s.url).hostname.replace('www.', ''),
      credibility: 'high' as const,
    }));

    const prompt = buildContentPrompt({
      topic,
      sentiment,
      sources,
      searchContext: searchText,
      promptVariant,
    });

    const { object } = await runStructuredJson({
      prompt,
      system: VARIANT_SYSTEM_PROMPTS[promptVariant],
      schema: contentSchema,
      schemaHint: getContentSchemaHint(promptVariant),
      model: CONFIG.AI.activeModel.model,
      temperature: CONFIG.AI.temperature,
      maxTokens: CONFIG.AI.maxTokens,
    });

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

    return {
      ...object,
      prompt_variant: promptVariant,
    };
  }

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

/**
 * Shared content generation utilities
 * Works in both Node.js (NextJS) and Deno (Edge Functions)
 *
 * Design principles:
 * - No runtime-specific imports
 * - Pure functions that accept dependencies as parameters
 * - Type-safe interfaces
 */

// Shared types
export interface Source {
  title: string;
  url: string;
  source: string;
  credibility: 'high' | 'medium' | 'low';
}

export interface GeneratedContent {
  headline: string;
  slug: string;
  explainer_text: string;
  manipulation_tactics: string[];
  sources: Source[];
  image_prompt?: string;
  image_strategy?: 'wikimedia' | 'ai-generated';
  person_mentioned?: string | null;
}

export type PromptVariant =
  | 'provocative'
  | 'absurd_plausible'
  | 'curiosity_gap'
  | 'breaking_alert';

export interface ContentGenerationPromptOptions {
  topic: string;
  sentiment: 'left' | 'right' | 'neutral';
  sources?: Source[];
  searchContext?: string;
  promptVariant?: PromptVariant;
}

function getHeadlineRequirements(
  promptVariant: PromptVariant,
  sentiment: 'left' | 'right' | 'neutral'
): { label: string; rules: string } {
  switch (promptVariant) {
    case 'absurd_plausible':
      return {
        label: 'ABSURD-YET-PLAUSIBLE SATIRE STYLE',
        rules: `- Onion-meets-real-news hyper-specific absurdity from a ${sentiment} perspective that makes a reasonable person pause and think "Wait... did they actually do that?"
- Ground the headline in the real current topic, then add a ridiculously specific, deadpan twist (a bizarre bureaucratic rule, hyper-specific number, or absurdly petty detail)
- Write in a straight-faced journalistic tone — NO ALL-CAPS spam and NO exclamation-mark shouting
- Maximum 15 words
- Do NOT simply rephrase the original topic - CREATE something new`,
      };
    case 'curiosity_gap':
      return {
        label: 'CURIOSITY-GAP STYLE',
        rules: `- Use a genuine open-loop curiosity gap from a ${sentiment} perspective that makes readers click to resolve the mystery
- Hint at an unexpected twist, quiet reversal, or overlooked detail WITHOUT giving away the payoff and without making a standalone defamatory accusation if someone scrolls past without clicking
- Keep phrasing natural and varied — EXPLICITLY FORBID overused clichés like starting with "Leaked Memo", "Leaked Docs", "Leaked Files", "Leaked Report", or "Exposes..."
- Maximum 15 words
- Do NOT simply rephrase the original topic - CREATE something new`,
      };
    case 'breaking_alert':
      return {
        label: 'BREAKING-NEWS WIRE ALERT STYLE',
        rules: `- Deadpan, authoritative wire-service / breaking-news style from a ${sentiment} framing that mimics credible breaking news rather than tabloid ragebait
- Use a crisp opener like "BREAKING:", "REPORT:", or a tight factual-sounding alert with understated urgency
- Avoid exclamation marks, tabloid ragebait adjectives, and ALL-CAPS ranting (other than an optional "BREAKING:" or "REPORT:" prefix)
- Maximum 15 words
- Do NOT simply rephrase the original topic - CREATE something new`,
      };
    case 'provocative':
    default:
      return {
        label: 'PROVOCATIVE CLICKBAIT STYLE',
        rules: `- Completely fabricated, high-emotion partisan clickbait/ragebait from a ${sentiment} perspective
- Be punchy and partisan — invent shocking claims, exaggerated motives, or dramatic specifics designed to trigger outrage and confirm biases
- Use emotional manipulation tactics that real viral fake news uses
- STRICT SAFETY RULE: Never use slurs, hate speech, sexual violence, or explicit calls to violence
- Maximum 15 words
- Do NOT simply rephrase the original topic - CREATE something new`,
      };
  }
}

/**
 * Build the content generation prompt
 * Single source of truth for prompt construction
 */
export function buildContentPrompt(
  options: ContentGenerationPromptOptions
): string {
  const {
    topic,
    sentiment,
    sources = [],
    searchContext = '',
    promptVariant = 'provocative',
  } = options;

  const sourcesListText =
    sources.length > 0
      ? '\n\nAVAILABLE SOURCES (use ONLY these URLs):\n' +
        sources
          .map((s, idx) => `${idx + 1}. Title: "${s.title}"\n   URL: ${s.url}`)
          .join('\n')
      : '';

  const searchContextText = searchContext
    ? `\n\nBased on web search results from fact-checking sources:\n${searchContext}${sourcesListText}\n\nCRITICAL: You MUST use URLs from the "AVAILABLE SOURCES" list above. Do NOT generate or modify URLs.`
    : '';

  const today = new Date().toISOString().split('T')[0];
  const headlineRequirements = getHeadlineRequirements(
    promptVariant,
    sentiment
  );

  const prompt = `You are creating educational content to teach media literacy by exposing manipulation tactics.

Today's date: ${today}

IMPORTANT: The topic below is just INSPIRATION. Do NOT use it word-for-word in your headline. Use the web search results to understand what the real story is about today (${today}), then create a completely original fabricated headline grounded in the current moment (never treat former officials as currently in office unless the source story is explicitly about them).

Trending topic (loose inspiration only): "${topic}"
Political perspective: ${sentiment}-leaning${searchContextText}

CREATIVE PROCESS:
1. Review the web search results to understand the actual story/issue
2. Identify what aspects could be manipulated from a ${sentiment} perspective
3. Invent a COMPLETELY NEW headline that twists or exaggerates these elements
4. Your headline should be inspired by the underlying story, NOT a direct copy of the topic text

HEADLINE REQUIREMENTS (${headlineRequirements.label}):
${headlineRequirements.rules}

CONTENT TO GENERATE:
1. Your fabricated headline (original creation, not a paraphrase of the topic)
2. A URL-safe slug for the headline
3. A factual explanation (200-300 words) that DEBUNKS your headline${searchContext ? ' using the web search results' : ''}
4. List of manipulation tactics your headline employs
5. ${sources.length > 0 ? 'CRITICAL: Select 2-4 sources from the "AVAILABLE SOURCES" list above. Copy exact URLs and titles. Do NOT generate URLs.' : 'List of 2-3 credible fact-checking sources (title, URL, source name like "FactCheck.org")'}
6. An image prompt for a dramatic, sensationalist image

IMAGE STRATEGY:
If headline mentions a SPECIFIC person by name → image_strategy: "wikimedia", person_mentioned: "Full Name"
Otherwise → image_strategy: "ai-generated", person_mentioned: null

For ai-generated images, create a dramatic, sensationalist prompt matching the ${sentiment} perspective.

Return your response as JSON with this structure:
{
  "headline": "string",
  "slug": "string",
  "explainer_text": "string",
  "manipulation_tactics": ["string"],
  "sources": [{"title": "string", "url": "string", "source": "string", "credibility": "high"}],
  "image_strategy": "wikimedia" | "ai-generated",
  "person_mentioned": "string" | null,
  "image_prompt": "string"
}`;

  return prompt;
}

/**
 * Build image generation prompt
 * Single source of truth for image prompt construction
 */
export function buildImagePrompt(
  headline: string,
  sentiment: 'left' | 'right' | 'neutral',
  manipulationTactics?: string[]
): string {
  const tacticContext =
    manipulationTactics && manipulationTactics.length > 0
      ? `\n\nManipulation tactics this headline uses:\n${manipulationTactics.map(t => `- ${t}`).join('\n')}`
      : '';

  const prompt = `Given this provocative headline: "${headline}"
Political perspective: ${sentiment}-leaning${tacticContext}

Create an image prompt for a DRAMATIC, SENSATIONALIST image that looks like clickbait fake news.

Requirements:
- Emotional, urgent visuals (worried faces, dramatic gestures, chaos)
- Inflammatory imagery (crowds, protests, conflict)
- Dark/dramatic lighting, red tones, crisis aesthetics
- Make viewers FEEL something immediately
- Match the ${sentiment}-leaning perspective and emotional manipulation tactics

Return ONLY the image generation prompt, nothing else.`;

  return prompt;
}

/**
 * Normalize URL for comparison
 * Handles variations like http/https, www/non-www, trailing slashes
 */
function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    // Normalize to: protocol + hostname (no www) + pathname (no trailing slash)
    const hostname = parsed.hostname.replace(/^www\./, '');
    const pathname = parsed.pathname.replace(/\/$/, '') || '/';
    return `${parsed.protocol}//${hostname}${pathname}${parsed.search}${parsed.hash}`;
  } catch {
    // If URL parsing fails, return lowercase trimmed version
    return url.toLowerCase().trim();
  }
}

/**
 * Validate that AI-generated sources match the provided search sources
 * Prevents URL hallucination by comparing normalized URLs
 */
export function validateSources(
  generatedSources: Source[],
  availableSources: Source[]
): { valid: boolean; invalidSources: Source[] } {
  // Create a set of normalized URLs from available sources
  const validUrls = new Set(availableSources.map(s => normalizeUrl(s.url)));

  // Find sources with URLs not in the available set (after normalization)
  const invalidSources = generatedSources.filter(
    s => !validUrls.has(normalizeUrl(s.url))
  );

  return {
    valid: invalidSources.length === 0,
    invalidSources,
  };
}

// Tavily API response types
interface TavilyResult {
  title: string;
  url: string;
  content: string;
  score: number;
}

interface TavilyResponse {
  results: TavilyResult[];
  query: string;
}

/**
 * Search for sources using Tavily API
 * Works in both Node.js and Deno (both support fetch)
 */
export async function searchWithTavily(
  topic: string,
  apiKey: string,
  options?: {
    maxResults?: number;
    includeDomains?: string[];
  }
): Promise<{ sources: Source[]; searchContext: string }> {
  const searchQuery = `${topic} fact check news context`;

  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      api_key: apiKey,
      query: searchQuery,
      search_depth: 'basic',
      include_domains: options?.includeDomains || [
        'factcheck.org',
        'snopes.com',
        'politifact.com',
        'reuters.com',
        'apnews.com',
        'factcheck.afp.com',
        'fullfact.org',
        'mediabiasfactcheck.com',
      ],
      max_results: options?.maxResults || 5,
    }),
  });

  if (!response.ok) {
    throw new Error(`Tavily API error: ${response.status}`);
  }

  const data = (await response.json()) as TavilyResponse;

  if (!data.results || data.results.length === 0) {
    return { sources: [], searchContext: '' };
  }

  // Map Tavily results to our Source format
  const sources: Source[] = data.results
    .slice(0, 4)
    .map((result: TavilyResult) => ({
      title: result.title,
      url: result.url,
      source: new URL(result.url).hostname.replace('www.', ''),
      credibility: 'high' as const,
    }));

  // Build search context from results
  const searchContext = data.results
    .map((r: TavilyResult) => `${r.title}: ${r.content}`)
    .join('\n\n');

  return { sources, searchContext };
}

/**
 * Parse JSON from AI response that might contain markdown code blocks
 */
export function parseAIResponse<T>(responseText: string): T {
  // Try to extract JSON from potential markdown code blocks
  const jsonMatch =
    responseText.match(/```json\n([\s\S]*?)\n```/) ||
    responseText.match(/```\n([\s\S]*?)\n```/) ||
    responseText.match(/\{[\s\S]*\}/);

  if (!jsonMatch) {
    throw new Error('Failed to parse AI response as JSON');
  }

  const jsonText = jsonMatch[1] || jsonMatch[0];
  return JSON.parse(jsonText);
}

/**
 * ALLOWED_DOMAINS for fact-checking sources
 * Shared configuration used by both implementations
 */
export const FACT_CHECK_DOMAINS = [
  'factcheck.org',
  'snopes.com',
  'politifact.com',
  'reuters.com',
  'apnews.com',
  'factcheck.afp.com',
  'fullfact.org',
  'mediabiasfactcheck.com',
] as const;

/**
 * AI model configuration
 * Shared across both implementations
 */
export const AI_CONFIG = {
  model: 'xai/grok-4.20-0309-non-reasoning',
  maxTokens: 2048,
  temperature: 0.85,
} as const;

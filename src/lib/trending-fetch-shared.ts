/**
 * Shared trending fetch logic
 * Used by both NextJS API route and Supabase Edge Function
 */

// @deno-types="npm:rss-parser@3.13.0"
// @ts-expect-error - Deno-style import for Edge Function, not compatible with Node
import Parser from 'npm:rss-parser@3.13.0';

export interface TrendingTopic {
  topic: string;
  source: string;
  source_url: string | null;
  engagement_score: number;
  fetched_at: string;
  sentiment_bias: string | null;
  sentiment_score: number | null;
  contention_score?: number;
  contention_type?: string | null;
  has_emotional_triggers?: boolean;
  has_absolutes?: boolean;
  has_us_vs_them?: boolean;
  is_debunked?: boolean;
}

export interface ContentionAnalysis {
  contention_score: number;
  contention_type: string | null;
  has_emotional_triggers: boolean;
  has_absolutes: boolean;
  has_us_vs_them: boolean;
}

export interface TopicWithContention extends TrendingTopic {
  contention_analysis: ContentionAnalysis;
}

/**
 * Fetch topics from a single RSS source
 */
export async function fetchRSSTopics(
  rssUrl: string,
  sourceName: string,
  _sourceCategory: string
): Promise<TrendingTopic[]> {
  console.log(`[RSS] Fetching from ${sourceName}...`);

  try {
    const parser = new Parser();
    const feed = await parser.parseURL(rssUrl);
    const topics: TrendingTopic[] = [];

    for (const item of feed.items) {
      // Clean up title
      const topic = cleanTitle(item.title || '');

      if (!topic || isGenericTitle(topic)) {
        continue;
      }

      // Calculate engagement score
      const engagementScore = estimateEngagement(
        item.pubDate || new Date().toISOString()
      );

      topics.push({
        topic,
        source: sourceName,
        source_url: item.link || null,
        engagement_score: engagementScore,
        fetched_at: new Date().toISOString(),
        sentiment_bias: null,
        sentiment_score: null,
      });
    }

    console.log(`[RSS] ${sourceName}: ${topics.length} topics extracted`);
    return topics;
  } catch (error) {
    const err = error as Error;
    console.error(`[RSS] Error fetching ${sourceName}:`, err.message);
    return [];
  }
}

/**
 * Clean up RSS title
 */
function cleanTitle(title: string): string {
  return title
    .replace(/\s*[-|]\s*[A-Z][a-z]+.*?$/, '') // Remove source attribution
    .trim()
    .substring(0, 200);
}

/**
 * Check if title is too generic
 */
function isGenericTitle(title: string): boolean {
  if (title.length < 20) {
    return true;
  }

  const generic = [
    /^watch$/i,
    /^read$/i,
    /^breaking$/i,
    /^live$/i,
    /^video$/i,
    /^opinion$/i,
  ];

  return generic.some(pattern => pattern.test(title));
}

/**
 * Estimate engagement based on recency
 */
function estimateEngagement(pubDate: string): number {
  const hoursAgo =
    (Date.now() - new Date(pubDate).getTime()) / (1000 * 60 * 60);

  // Base score: 150 for partisan sources (higher than mainstream)
  const baseScore = 150;
  const recencyBonus = Math.max(0, 100 - hoursAgo * 2);

  return Math.round(baseScore + recencyBonus);
}

/**
 * RSS feed URLs by source
 */
export const RSS_FEEDS: Record<string, string> = {
  snopes: 'https://www.snopes.com/feed/',
  politifact: 'https://www.politifact.com/rss/all/',
  'factcheck-org': 'https://www.factcheck.org/feed/',
  breitbart: 'https://www.breitbart.com/feed/',
  'gateway-pundit': 'https://www.thegatewaypundit.com/feed/',
  'daily-wire': 'https://www.dailywire.com/feeds/rss.xml',
  infowars: 'https://www.infowars.com/feed/',
  zerohedge: 'https://feeds.feedburner.com/zerohedge/feed',
};

/**
 * Deduplicate similar topics using simple similarity check
 */
export function deduplicateTopics(topics: TrendingTopic[]): TrendingTopic[] {
  const unique: TrendingTopic[] = [];
  const seen = new Set<string>();

  for (const topic of topics) {
    // Create a normalized key for comparison
    const normalized = topic.topic
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .sort()
      .join(' ');

    // Check if we've seen a very similar topic
    let isDuplicate = false;
    for (const key of seen) {
      const similarity = calculateSimilarity(normalized, key);
      if (similarity > 0.8) {
        isDuplicate = true;
        break;
      }
    }

    if (!isDuplicate) {
      seen.add(normalized);
      unique.push(topic);
    }
  }

  console.log(`[Dedup] ${topics.length} → ${unique.length} unique topics`);
  return unique;
}

/**
 * Calculate similarity between two strings (0-1)
 */
function calculateSimilarity(str1: string, str2: string): number {
  const words1 = new Set(str1.split(/\s+/));
  const words2 = new Set(str2.split(/\s+/));

  const intersection = new Set([...words1].filter(x => words2.has(x)));
  const union = new Set([...words1, ...words2]);

  return intersection.size / union.size;
}

/**
 * Score topics for contention using AI
 * This analyzes how sensational/clickbaity each topic is
 */
export async function scoreContention(
  topics: TrendingTopic[],
  _anthropicApiKey: string
): Promise<TopicWithContention[]> {
  console.log(`[Contention] Scoring ${topics.length} topics...`);

  // For now, return topics with default contention scores
  // In the future, this will use AI to analyze sensationalism
  return topics.map(topic => ({
    ...topic,
    contention_analysis: {
      contention_score: 70, // Default mid-high score
      contention_type: 'clickbait',
      has_emotional_triggers: true,
      has_absolutes: false,
      has_us_vs_them: false,
    },
  }));
}

/**
 * Filter topics by minimum contention score
 */
export function filterByContention(
  topics: TopicWithContention[],
  minScore: number
): TopicWithContention[] {
  const filtered = topics.filter(
    t => t.contention_analysis.contention_score >= minScore
  );
  console.log(
    `[Filter] ${topics.length} → ${filtered.length} topics (min score: ${minScore})`
  );
  return filtered;
}

/**
 * Filter topics by contention type
 */
export function filterByType(
  topics: TopicWithContention[],
  allowedTypes: string[]
): TopicWithContention[] {
  const filtered = topics.filter(t =>
    t.contention_analysis.contention_type
      ? allowedTypes.includes(t.contention_analysis.contention_type)
      : true
  );
  console.log(
    `[Filter] ${topics.length} → ${filtered.length} topics (types: ${allowedTypes.join(', ')})`
  );
  return filtered;
}

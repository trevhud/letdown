import { injectable } from 'tsyringe';
import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';
import { CONFIG } from '@/config/constants';
import { Database } from '@/../supabase/types';

type TrendingTopic = Database['public']['Tables']['trending_topics']['Insert'];

const biasAnalysisSchema = z.object({
  sentiment_bias: z
    .enum(['left', 'right', 'neutral'])
    .describe('Political lean of the topic'),
  sentiment_score: z
    .number()
    .min(-1)
    .max(1)
    .describe('Strength of bias: -1 (far left) to 1 (far right), 0 (neutral)'),
  is_appropriate: z
    .boolean()
    .describe(
      'Whether this topic is suitable for educational content (not too sensitive, divisive without being hateful)'
    ),
  reason: z.string().optional().describe('If inappropriate, why?'),
});

@injectable()
export class TopicScoringService {
  /**
   * Score and filter topics
   * - Detects partisan bias using AI
   * - Filters topics in blacklist
   * - Applies minimum engagement threshold
   */
  async scoreTopics(topics: TrendingTopic[]): Promise<TrendingTopic[]> {
    console.log(`\nScoring ${topics.length} topics...`);

    // Filter out blacklisted and low-engagement topics first
    const eligibleTopics = topics.filter(topic => {
      if (this.isBlacklisted(topic.topic)) {
        console.log(`Skipped blacklisted: "${topic.topic}"`);
        return false;
      }
      if ((topic.engagement_score || 0) < CONFIG.TRENDING.minEngagementScore) {
        return false;
      }
      return true;
    });

    console.log(`${eligibleTopics.length} topics eligible for AI analysis`);

    // Process AI analysis in parallel batches of 10
    const BATCH_SIZE = 10;
    const scoredTopics: TrendingTopic[] = [];

    for (let i = 0; i < eligibleTopics.length; i += BATCH_SIZE) {
      const batch = eligibleTopics.slice(i, i + BATCH_SIZE);
      console.log(
        `Processing batch ${Math.floor(i / BATCH_SIZE) + 1} (${batch.length} topics)...`
      );

      const batchPromises = batch.map(async topic => {
        if (CONFIG.TRENDING.partisanDetection) {
          try {
            const analysis = await this.detectBias(topic.topic);

            console.log(
              `"${topic.topic}" - ${analysis.sentiment_bias} (${analysis.sentiment_score}), Appropriate: ${analysis.is_appropriate}`
            );

            if (!analysis.is_appropriate) {
              console.log(`  Rejected: ${analysis.reason}`);
              return null;
            }

            topic.sentiment_bias = analysis.sentiment_bias;
            topic.sentiment_score = analysis.sentiment_score;
            return topic;
          } catch (error) {
            console.error(`AI error for "${topic.topic}":`, error);
            topic.sentiment_bias = 'neutral';
            topic.sentiment_score = 0;
            return topic;
          }
        } else {
          topic.sentiment_bias = 'neutral';
          topic.sentiment_score = 0;
          return topic;
        }
      });

      const batchResults = await Promise.all(batchPromises);
      scoredTopics.push(
        ...batchResults.filter((t): t is TrendingTopic => t !== null)
      );
    }

    console.log(`${scoredTopics.length} topics passed all filters`);

    // Sort by engagement score (highest first)
    return scoredTopics.sort(
      (a, b) => (b.engagement_score || 0) - (a.engagement_score || 0)
    );
  }

  /**
   * Use AI to detect political bias in a topic
   */
  private async detectBias(topic: string) {
    const { object } = await generateObject({
      model: anthropic('claude-sonnet-4-5-20250929'),
      schema: biasAnalysisSchema,
      prompt: `Analyze this trending topic for political bias:

Topic: "${topic}"

Determine:
1. Does it lean left, right, or is it neutral?
2. How strong is the bias? (-1 = far left, 0 = neutral, 1 = far right)
3. Is it appropriate for educational content about media manipulation?
   - Appropriate: Most political issues, policy debates, current events, controversies, social issues
   - Inappropriate ONLY: Explicit sexual content, graphic violence descriptions, hate speech targeting individuals
   - Celebrity gossip, sports, entertainment = appropriate (neutral topics)

Be LENIENT - we want to educate people about ALL types of media manipulation. Only mark as inappropriate if truly harmful or not suitable for public education.

Be objective and consider the topic itself, not how it might be discussed.`,
      temperature: 0.3, // Lower temperature for more consistent analysis
    });

    return object;
  }

  /**
   * Check if topic contains blacklisted keywords
   */
  private isBlacklisted(topic: string): boolean {
    const topicLower = topic.toLowerCase();
    return CONFIG.CONTENT.topicsToAvoid.some(keyword =>
      topicLower.includes(keyword.toLowerCase())
    );
  }

  /**
   * Deduplicate topics that are too similar
   */
  deduplicateTopics(topics: TrendingTopic[]): TrendingTopic[] {
    const seen = new Set<string>();
    const deduplicated: TrendingTopic[] = [];

    for (const topic of topics) {
      const normalized = this.normalizeTopic(topic.topic);

      if (!seen.has(normalized)) {
        seen.add(normalized);
        deduplicated.push(topic);
      }
    }

    return deduplicated;
  }

  private normalizeTopic(topic: string): string {
    // Normalize for comparison: lowercase, remove punctuation, trim
    return topic
      .toLowerCase()
      .replace(/[^\w\s]/g, '')
      .trim();
  }
}

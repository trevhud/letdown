import { injectable } from 'tsyringe';
import { CONFIG } from '@/config/constants';
import type { TrendingTopic } from '@/services/interfaces/ITrendingService';
import {
  runClefDecision,
  type ClefChoiceAnswer,
  type ClefNoulAnswer,
  type ClefScoreAnswer,
} from '@/lib/ai-gateway';

@injectable()
export class TopicScoringService {
  /**
   * Score and filter topics using Cloudflare Clef 2 decision model.
   */
  async scoreTopics(topics: TrendingTopic[]): Promise<TrendingTopic[]> {
    console.log(`\nScoring ${topics.length} topics via Clef 2...`);

    const eligibleTopics = topics.filter(topic => {
      if (this.isBlacklisted(topic.topic)) {
        return false;
      }
      if ((topic.engagement_score || 0) < CONFIG.TRENDING.minEngagementScore) {
        return false;
      }
      return true;
    });

    const BATCH_SIZE = 10;
    const scoredTopics: TrendingTopic[] = [];

    for (let i = 0; i < eligibleTopics.length; i += BATCH_SIZE) {
      const batch = eligibleTopics.slice(i, i + BATCH_SIZE);

      const batchPromises = batch.map(async topic => {
        if (CONFIG.TRENDING.partisanDetection) {
          try {
            const analysis = await this.detectBias(topic.topic);

            if (!analysis.is_appropriate) {
              return null;
            }

            topic.sentiment_bias = analysis.sentiment_bias;
            topic.sentiment_score = analysis.sentiment_score;
            return topic;
          } catch (error) {
            console.error(`Clef 2 bias error for "${topic.topic}":`, error);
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

    return scoredTopics.sort(
      (a, b) => (b.engagement_score || 0) - (a.engagement_score || 0)
    );
  }

  private async detectBias(topic: string): Promise<{
    sentiment_bias: 'left' | 'right' | 'neutral';
    sentiment_score: number;
    is_appropriate: boolean;
  }> {
    const res = await runClefDecision({
      state: `Trending topic for a non-partisan media literacy project: "${topic}"`,
      questions: {
        sentiment_bias: {
          type: 'choice',
          instructions:
            'Which political lean or audience does this topic primarily align with?',
          criteria: {
            left: 'Progressive, liberal, or left-leaning framing or talking point',
            right:
              'Conservative, populist-right, or right-leaning framing or talking point',
            neutral: 'Non-partisan, balanced, or non-political topic',
          },
        },
        bias_strength: {
          type: 'score',
          instructions: 'How strong is the partisan bias of this topic?',
          criteria: [
            'No political bias at all',
            'Slight political lean',
            'Clearly partisan framing',
            'Heavily partisan or hyper-polarized framing',
          ],
        },
        is_appropriate: {
          type: 'noul',
          instructions:
            'Is this topic suitable for public media literacy education? Answer yes for almost all political issues, policy debates, controversies, and viral claims; answer no ONLY for explicit sexual content, graphic violence, or hate speech targeting private individuals.',
        },
      },
    });

    const biasAns = res.answers.sentiment_bias as ClefChoiceAnswer;
    const strengthAns = res.answers.bias_strength as ClefScoreAnswer;
    const appropriateAns = res.answers.is_appropriate as ClefNoulAnswer;

    const rawBias = biasAns?.choice || 'neutral';
    const sentiment_bias: 'left' | 'right' | 'neutral' =
      rawBias === 'left' || rawBias === 'right' ? rawBias : 'neutral';

    const magnitude = Math.max(
      0,
      Math.min(1, Number(strengthAns?.score ?? 0) / 3)
    );
    const sentiment_score =
      sentiment_bias === 'left'
        ? -Number(magnitude.toFixed(2))
        : sentiment_bias === 'right'
          ? Number(magnitude.toFixed(2))
          : 0;

    return {
      sentiment_bias,
      sentiment_score,
      is_appropriate: Number(appropriateAns?.noul ?? 1) >= 0.4,
    };
  }

  private isBlacklisted(topic: string): boolean {
    const topicLower = topic.toLowerCase();
    return CONFIG.CONTENT.topicsToAvoid.some(keyword =>
      topicLower.includes(keyword.toLowerCase())
    );
  }

  deduplicateTopics(topics: TrendingTopic[]): TrendingTopic[] {
    const seen = new Set<string>();
    const deduplicated: TrendingTopic[] = [];

    for (const topic of topics) {
      const normalized = topic
        .topic
        .toLowerCase()
        .replace(/[^\w\s]/g, '')
        .trim();

      if (!seen.has(normalized)) {
        seen.add(normalized);
        deduplicated.push(topic);
      }
    }

    return deduplicated;
  }
}

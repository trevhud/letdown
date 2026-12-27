import { injectable } from 'tsyringe';
import { TrendingTopic } from '@/services/interfaces/ITrendingService';
import {
  runClefDecision,
  type ClefChoiceAnswer,
  type ClefNoulAnswer,
  type ClefScoreAnswer,
} from '@/lib/ai-gateway';

export interface ContentionAnalysis {
  contention_score: number;
  contention_type:
    | 'clickbait'
    | 'conspiracy'
    | 'partisan'
    | 'mainstream'
    | 'neutral';
  has_emotional_triggers: boolean;
  has_absolutes: boolean;
  has_us_vs_them: boolean;
  explanation: string;
}

const VALID_TYPES = new Set([
  'clickbait',
  'conspiracy',
  'partisan',
  'mainstream',
  'neutral',
]);

@injectable()
export class ContentionFilter {
  /**
   * Score topics by contention/sensationalism using Cloudflare Clef 2 decision model.
   */
  async scoreContention(
    topics: TrendingTopic[]
  ): Promise<
    Array<TrendingTopic & { contention_analysis: ContentionAnalysis }>
  > {
    console.log(`\nScoring contention for ${topics.length} topics via Clef 2...`);

    const BATCH_SIZE = 10;
    const scoredTopics: Array<
      TrendingTopic & { contention_analysis: ContentionAnalysis }
    > = [];

    for (let i = 0; i < topics.length; i += BATCH_SIZE) {
      const batch = topics.slice(i, i + BATCH_SIZE);
      const batchPromises = batch.map(async topic => {
        try {
          const analysis = await this.analyzeContention(topic.topic);
          return {
            ...topic,
            contention_analysis: analysis,
          };
        } catch (error) {
          console.error(
            `Contention analysis error for "${topic.topic}":`,
            error
          );
          return {
            ...topic,
            contention_analysis: {
              contention_score: 50,
              contention_type: 'neutral' as const,
              has_emotional_triggers: false,
              has_absolutes: false,
              has_us_vs_them: false,
              explanation: 'Error during Clef 2 analysis, defaulted to neutral',
            },
          };
        }
      });

      const batchResults = await Promise.all(batchPromises);
      scoredTopics.push(...batchResults);
    }

    return scoredTopics;
  }

  filterByContention(
    topics: Array<TrendingTopic & { contention_analysis: ContentionAnalysis }>,
    minScore: number = 60
  ): Array<TrendingTopic & { contention_analysis: ContentionAnalysis }> {
    return topics.filter(
      t => t.contention_analysis.contention_score >= minScore
    );
  }

  filterByType(
    topics: Array<TrendingTopic & { contention_analysis: ContentionAnalysis }>,
    allowedTypes: string[]
  ): Array<TrendingTopic & { contention_analysis: ContentionAnalysis }> {
    return topics.filter(t =>
      allowedTypes.includes(t.contention_analysis.contention_type)
    );
  }

  private async analyzeContention(topic: string): Promise<ContentionAnalysis> {
    const res = await runClefDecision({
      state: `Trending news/social media topic headline: "${topic}"`,
      questions: {
        contention_level: {
          type: 'score',
          instructions:
            'Rate how contentious, sensational, or clickbaity this topic is.',
          criteria: [
            'Completely neutral, routine, or boring news (weather, sports, procedural updates)',
            'Mildly interesting mainstream news with low emotional charge',
            'Moderately controversial policy debate, cultural flashpoint, or economic anxiety',
            'Strongly partisan, provocative, or emotionally charged framing',
            'Extreme ragebait, conspiracy language, ALL CAPS, or sensationalist fear-mongering',
          ],
        },
        contention_type: {
          type: 'choice',
          instructions: 'Classify the primary contention style of this topic.',
          criteria: {
            clickbait:
              'Designed to provoke clicks with emotional manipulation or exaggerated claims',
            conspiracy:
              'Alternative narratives, secret plots, or "what they do not want you to know"',
            partisan: 'Clearly left-leaning or right-leaning political framing',
            mainstream:
              'Controversial subject reported in straightforward mainstream news style',
            neutral: 'Not particularly contentious or political',
          },
        },
        has_emotional_triggers: {
          type: 'noul',
          instructions:
            'Does this topic use strong emotional trigger words (e.g., OUTRAGE, SHOCKING, DEVASTATING, BETRAYAL, DESTROY)?',
        },
        has_absolutes: {
          type: 'noul',
          instructions:
            'Does this topic use absolute language (e.g., ALWAYS, NEVER, EVERYONE, NO ONE, ALL)?',
        },
        has_us_vs_them: {
          type: 'noul',
          instructions:
            'Does this topic create an us-vs-them framing pitting one group against another?',
        },
      },
    });

    const scoreAns = res.answers.contention_level as ClefScoreAnswer;
    const typeAns = res.answers.contention_type as ClefChoiceAnswer;
    const emotionalAns = res.answers.has_emotional_triggers as ClefNoulAnswer;
    const absolutesAns = res.answers.has_absolutes as ClefNoulAnswer;
    const usVsThemAns = res.answers.has_us_vs_them as ClefNoulAnswer;

    // Rubric has 5 levels (0..4) -> map linearly to 0..100
    const rawScore = Number(scoreAns?.score ?? 2);
    const contentionScore = Math.max(
      0,
      Math.min(100, Math.round((rawScore / 4) * 100))
    );
    const rawType = typeAns?.choice || 'neutral';
    const contentionType = VALID_TYPES.has(rawType)
      ? (rawType as ContentionAnalysis['contention_type'])
      : 'neutral';

    return {
      contention_score: contentionScore,
      contention_type: contentionType,
      has_emotional_triggers: Number(emotionalAns?.noul ?? 0) >= 0.5,
      has_absolutes: Number(absolutesAns?.noul ?? 0) >= 0.5,
      has_us_vs_them: Number(usVsThemAns?.noul ?? 0) >= 0.5,
      explanation: `Clef 2 decision: ${contentionType} (score ${contentionScore}/100)`,
    };
  }
}

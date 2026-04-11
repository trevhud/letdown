import { injectable } from 'tsyringe';
import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';
import { TrendingTopic } from '@/services/interfaces/ITrendingService';

const contentionAnalysisSchema = z.object({
  contention_score: z
    .number()
    .min(0)
    .max(100)
    .describe(
      'How contentious/sensational is this topic? 0=boring, 100=extremely provocative'
    ),
  contention_type: z
    .enum(['clickbait', 'conspiracy', 'partisan', 'mainstream', 'neutral'])
    .describe('Type of contention'),
  has_emotional_triggers: z
    .boolean()
    .describe('Does it use emotional language (OUTRAGE, SHOCKING, etc)?'),
  has_absolutes: z
    .boolean()
    .describe('Does it use absolutes (ALWAYS, NEVER, EVERYONE, NO ONE)?'),
  has_us_vs_them: z.boolean().describe('Does it create us-vs-them framing?'),
  explanation: z.string().describe('Brief explanation of the contention score'),
});

export type ContentionAnalysis = z.infer<typeof contentionAnalysisSchema>;

@injectable()
export class ContentionFilter {
  /**
   * Score topics by contention/sensationalism
   * Uses AI to detect clickbait signals, emotional triggers, absolutes
   */
  async scoreContention(
    topics: TrendingTopic[]
  ): Promise<
    Array<TrendingTopic & { contention_analysis: ContentionAnalysis }>
  > {
    console.log(`\nScoring contention for ${topics.length} topics...`);

    // Process in parallel batches of 10
    const BATCH_SIZE = 10;
    const scoredTopics: Array<
      TrendingTopic & { contention_analysis: ContentionAnalysis }
    > = [];

    for (let i = 0; i < topics.length; i += BATCH_SIZE) {
      const batch = topics.slice(i, i + BATCH_SIZE);
      console.log(
        `Processing contention batch ${Math.floor(i / BATCH_SIZE) + 1} (${batch.length} topics)...`
      );

      const batchPromises = batch.map(async topic => {
        try {
          const analysis = await this.analyzeContention(topic.topic);

          console.log(
            `"${topic.topic}" - Score: ${analysis.contention_score}, Type: ${analysis.contention_type}`
          );

          return {
            ...topic,
            contention_analysis: analysis,
          };
        } catch (error) {
          console.error(
            `Contention analysis error for "${topic.topic}":`,
            error
          );
          // Default to neutral on error
          return {
            ...topic,
            contention_analysis: {
              contention_score: 50,
              contention_type: 'neutral' as const,
              has_emotional_triggers: false,
              has_absolutes: false,
              has_us_vs_them: false,
              explanation: 'Error during analysis, defaulted to neutral',
            },
          };
        }
      });

      const batchResults = await Promise.all(batchPromises);
      scoredTopics.push(...batchResults);
    }

    console.log(
      `Contention scoring complete: ${scoredTopics.length} topics scored`
    );

    return scoredTopics;
  }

  /**
   * Filter topics by minimum contention score
   */
  filterByContention(
    topics: Array<TrendingTopic & { contention_analysis: ContentionAnalysis }>,
    minScore: number = 60
  ): Array<TrendingTopic & { contention_analysis: ContentionAnalysis }> {
    const filtered = topics.filter(
      t => t.contention_analysis.contention_score >= minScore
    );
    console.log(
      `Filtered ${topics.length} → ${filtered.length} topics (min score: ${minScore})`
    );
    return filtered;
  }

  /**
   * Filter topics by contention type
   */
  filterByType(
    topics: Array<TrendingTopic & { contention_analysis: ContentionAnalysis }>,
    allowedTypes: string[]
  ): Array<TrendingTopic & { contention_analysis: ContentionAnalysis }> {
    const filtered = topics.filter(t =>
      allowedTypes.includes(t.contention_analysis.contention_type)
    );
    console.log(
      `Filtered by type (allowed: ${allowedTypes.join(', ')}): ${topics.length} → ${filtered.length} topics`
    );
    return filtered;
  }

  /**
   * Use AI to analyze contention level
   */
  private async analyzeContention(topic: string): Promise<ContentionAnalysis> {
    const { object } = await generateObject({
      model: anthropic('claude-sonnet-4-5-20250929'),
      schema: contentionAnalysisSchema,
      prompt: `Analyze this trending topic for contention and sensationalism:

Topic: "${topic}"

Score the topic from 0-100 based on how contentious/sensational it is:

**High Contention (70-100):**
- Uses ALL CAPS or excessive punctuation (!!!)
- Emotional triggers: OUTRAGE, SHOCKING, DEVASTATING, BETRAYAL, etc.
- Absolutes: ALWAYS, NEVER, EVERYONE, NO ONE
- Us-vs-them framing: "THEY don't want you to know..."
- Conspiracy language: "The truth about...", "What THEY won't tell you"
- Partisan clickbait: "Liberals/Conservatives HATE this..."
- Fear-mongering: "This will DESTROY...", "The END of..."

**Medium Contention (40-70):**
- Controversial but factual: "Trump indicted", "Biden proposes tax increase"
- Divisive policy debates: abortion, guns, immigration
- Cultural flashpoints: DEI, trans rights, religious freedom
- Economic anxiety: inflation, layoffs, recession fears

**Low Contention (0-40):**
- Neutral news: weather, sports scores, celebrity births
- Procedural updates: bill passes committee, hearing scheduled
- Human interest: heartwarming story, local event
- Scientific discoveries (unless controversial)

Identify the type of contention:
- **clickbait**: Designed to provoke clicks with emotional manipulation
- **conspiracy**: Alternative narratives, "what they don't want you to know"
- **partisan**: Clearly left or right-leaning framing
- **mainstream**: Controversial but from mainstream sources
- **neutral**: Not particularly contentious

Be realistic - most topics should score 30-70. Only truly sensational clickbait should get 80+.`,
      temperature: 0.3,
    });

    return object;
  }
}

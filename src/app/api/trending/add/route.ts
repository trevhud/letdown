import { container } from '@/lib/di-container';
import { TopicScoringService } from '@/services/trending/TopicScoringService';
import type { TrendingTopic } from '@/services/interfaces/ITrendingService';
import { getDB, hydrateTopic, newId, nowIso } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { topic, sentiment } = (await request.json()) as {
      topic?: string;
      sentiment?: 'left' | 'right' | 'neutral';
    };

    if (!topic || typeof topic !== 'string') {
      return NextResponse.json(
        { error: 'Topic is required and must be a string' },
        { status: 400 }
      );
    }

    const scoringService = container.resolve<TopicScoringService>(
      'TopicScoringService'
    );

    const now = nowIso();
    const newTopic: TrendingTopic = {
      topic: topic.trim(),
      source: 'manual',
      engagement_score: 1000,
      fetched_at: now,
      sentiment_bias: sentiment || null,
      sentiment_score: null,
    };

    if (!sentiment) {
      try {
        const [scored] = await scoringService.scoreTopics([newTopic]);
        if (scored) {
          newTopic.sentiment_bias = scored.sentiment_bias;
          newTopic.sentiment_score = scored.sentiment_score;
        }
      } catch (error) {
        console.error('Error detecting bias for manual topic:', error);
      }
    } else {
      newTopic.sentiment_score =
        sentiment === 'left' ? -0.5 : sentiment === 'right' ? 0.5 : 0;
    }

    const db = await getDB();
    const id = newId();
    await db
      .prepare(
        `INSERT INTO trending_topics (
           id, topic, source, engagement_score, fetched_at, sentiment_bias, sentiment_score, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        newTopic.topic,
        newTopic.source,
        newTopic.engagement_score ?? 1000,
        newTopic.fetched_at || now,
        newTopic.sentiment_bias || null,
        newTopic.sentiment_score ?? 0,
        now
      )
      .run();

    const saved = await db
      .prepare('SELECT * FROM trending_topics WHERE id = ?')
      .bind(id)
      .first<Record<string, unknown>>();

    return NextResponse.json({
      success: true,
      topic: hydrateTopic(saved),
    });
  } catch (error) {
    const err = error as Error;
    console.error('Manual topic addition error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

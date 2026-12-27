import { NextRequest, NextResponse } from 'next/server';
import { getDB, newId, nowIso } from '@/lib/db';

function verifyApiSecret(request: NextRequest): boolean {
  const apiSecret = request.headers.get('x-api-secret');
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    console.warn('[ContentGen] CRON_SECRET not configured');
    return false;
  }
  return apiSecret === expectedSecret;
}

export async function POST(request: NextRequest) {
  try {
    if (!verifyApiSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      batch_size?: number;
    };
    const batchSize = body.batch_size ?? 10;

    const db = await getDB();
    const { results: existingTopics } = await db
      .prepare(
        `SELECT id, topic, sentiment_bias, contention_score
         FROM trending_topics
         ORDER BY contention_score DESC, engagement_score DESC
         LIMIT ?`
      )
      .bind(batchSize * 2)
      .all<{
        id: string;
        topic: string;
        sentiment_bias: string | null;
        contention_score: number | null;
      }>();

    if (!existingTopics || existingTopics.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No trending topics available. Run /api/trending/fetch first.',
        topicsAvailable: 0,
        queued: 0,
      });
    }

    const { results: existingQueue } = await db
      .prepare(
        "SELECT topic_id FROM content_generation_queue WHERE status IN ('pending', 'processing', 'completed')"
      )
      .all<{ topic_id: string | null }>();

    const queuedTopicIds = new Set(
      (existingQueue || []).map(q => q.topic_id).filter(Boolean)
    );
    const availableTopics = existingTopics.filter(
      t => !queuedTopicIds.has(t.id)
    );
    const topicsToQueue = availableTopics.slice(0, batchSize);

    const now = nowIso();
    const results: Array<{
      topic: string;
      queueId?: string;
      success: boolean;
      error?: string;
    }> = [];

    for (let index = 0; index < topicsToQueue.length; index++) {
      const topicData = topicsToQueue[index];
      const baseSentiment = index % 2 === 0 ? 'left' : 'right';
      const sentiment: 'left' | 'right' =
        topicData.sentiment_bias === 'left' ||
        topicData.sentiment_bias === 'right'
          ? topicData.sentiment_bias
          : baseSentiment;

      const queueId = newId();
      try {
        await db
          .prepare(
            `INSERT INTO content_generation_queue (
               id, topic_id, topic, sentiment, status, priority, attempts, max_attempts, created_at
             ) VALUES (?, ?, ?, ?, 'pending', ?, 0, 3, ?)`
          )
          .bind(
            queueId,
            topicData.id,
            topicData.topic,
            sentiment,
            topicData.contention_score || 0,
            now
          )
          .run();
        results.push({ topic: topicData.topic, queueId, success: true });
      } catch (err) {
        results.push({
          topic: topicData.topic,
          success: false,
          error: err instanceof Error ? err.message : 'Failed to queue',
        });
      }
    }

    const successCount = results.filter(r => r.success).length;
    return NextResponse.json({
      success: true,
      message: `Queued ${successCount} of ${topicsToQueue.length} topics for content generation`,
      topicsAvailable: existingTopics.length,
      topicsNotQueued: availableTopics.length,
      queued: successCount,
      results,
    });
  } catch (error) {
    console.error('[ContentGen] Error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to process content generation job',
      },
      { status: 500 }
    );
  }
}

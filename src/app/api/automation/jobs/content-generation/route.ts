import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

// Verify API secret
function verifyApiSecret(request: NextRequest): boolean {
  const apiSecret = request.headers.get('x-api-secret');
  const expectedSecret = process.env.CRON_SECRET;

  if (!expectedSecret) {
    console.warn('[ContentGen] CRON_SECRET not configured');
    return false;
  }

  return apiSecret === expectedSecret;
}

// POST /api/automation/jobs/content-generation
// This endpoint pulls trending topics from database and queues them for processing
export async function POST(request: NextRequest) {
  try {
    // Verify API secret from pg_cron
    if (!verifyApiSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { batch_size = 10, triggered_by } = body;

    console.log(
      `[ContentGen] Triggered by: ${triggered_by}, batch size: ${batch_size}`
    );

    // Step 1: Get trending topics from database (pre-fetched by /api/trending/fetch)
    console.log(
      '[ContentGen] Step 1: Fetching trending topics from database...'
    );

    const { data: existingTopics, error: fetchError } = await supabaseAdmin
      .from('trending_topics')
      .select('*')
      .order('contention_score', { ascending: false })
      .order('engagement_score', { ascending: false })
      .limit(batch_size * 2); // Get 2x batch size for deduplication

    if (fetchError) {
      throw new Error(`Failed to fetch topics: ${fetchError.message}`);
    }

    if (!existingTopics || existingTopics.length === 0) {
      console.log('[ContentGen] No trending topics in database');
      return NextResponse.json({
        success: true,
        message: 'No trending topics available. Run /api/trending/fetch first.',
        topicsAvailable: 0,
        queued: 0,
      });
    }

    console.log(
      `[ContentGen] Found ${existingTopics.length} topics in database`
    );

    // Step 2: Filter out topics already queued or generated
    const { data: existingQueue } = await supabaseAdmin
      .from('content_generation_queue')
      .select('topic_id')
      .in('status', ['pending', 'processing', 'completed']);

    const queuedTopicIds = new Set(existingQueue?.map(q => q.topic_id) || []);

    const availableTopics = existingTopics.filter(
      t => !queuedTopicIds.has(t.id)
    );

    console.log(`[ContentGen] ${availableTopics.length} topics not yet queued`);

    // Limit to batch_size
    const topicsToQueue = availableTopics.slice(0, batch_size);

    console.log(
      `[ContentGen] Queueing ${topicsToQueue.length} topics for processing`
    );

    // Step 3: Create queue items (in parallel) - topics already in database
    const queuePromises = topicsToQueue.map(async (topicData, index) => {
      try {
        // Determine sentiment (alternate between left/right for balance)
        // Note: We only generate left/right content (no neutral) for targeted page posting
        const baseSentiment = index % 2 === 0 ? 'left' : 'right';
        const sentiment: 'left' | 'right' =
          topicData.sentiment_bias === 'left' ||
          topicData.sentiment_bias === 'right'
            ? (topicData.sentiment_bias as 'left' | 'right')
            : baseSentiment;

        // Create queue item for async processing
        const { data: queueItem, error: queueError } = await supabaseAdmin
          .from('content_generation_queue')
          .insert({
            topic_id: topicData.id,
            topic: topicData.topic,
            sentiment,
            priority: topicData.contention_score || 0,
          })
          .select()
          .single();

        if (queueError) {
          console.error(
            `Failed to queue topic: ${topicData.topic}`,
            queueError
          );
          return {
            topic: topicData.topic,
            success: false,
            error: 'Failed to queue',
          };
        }

        console.log(`✓ Queued: ${topicData.topic}`);

        return {
          topic: topicData.topic,
          queueId: queueItem.id,
          success: true,
        };
      } catch (error) {
        console.error(`Failed to process topic ${topicData.topic}:`, error);
        return {
          topic: topicData.topic,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        };
      }
    });

    const queueResults = await Promise.all(queuePromises);

    const successCount = queueResults.filter(r => r.success).length;

    console.log(
      `[ContentGen] Complete: Queued ${successCount}/${topicsToQueue.length} items`
    );

    return NextResponse.json({
      success: true,
      message: `Queued ${successCount} of ${topicsToQueue.length} topics for content generation`,
      topicsAvailable: existingTopics.length,
      topicsNotQueued: availableTopics.length,
      queued: successCount,
      results: queueResults,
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

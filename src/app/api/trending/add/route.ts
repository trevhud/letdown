import { container } from '@/lib/di-container';
import { TopicScoringService } from '@/services/trending/TopicScoringService';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { Database } from '@/../supabase/types';

type TrendingTopic = Database['public']['Tables']['trending_topics']['Insert'];

export async function POST(request: NextRequest) {
  try {
    const { topic, sentiment } = await request.json();

    if (!topic || typeof topic !== 'string') {
      return NextResponse.json(
        { error: 'Topic is required and must be a string' },
        { status: 400 }
      );
    }

    console.log(`Manually adding topic: "${topic}"`);

    // Get scoring service to analyze bias
    const scoringService = container.resolve<TopicScoringService>(
      'TopicScoringService'
    );

    // Create topic object
    const newTopic: TrendingTopic = {
      topic: topic.trim(),
      source: 'manual',
      engagement_score: 1000, // Give manual topics high score so they show up
      fetched_at: new Date().toISOString(),
      sentiment_bias: sentiment || null, // Allow manual override
      sentiment_score: null,
    };

    // If no manual sentiment provided, use AI to detect bias
    if (!sentiment) {
      try {
        const [scored] = await scoringService.scoreTopics([newTopic]);
        if (scored) {
          newTopic.sentiment_bias = scored.sentiment_bias;
          newTopic.sentiment_score = scored.sentiment_score;
        }
      } catch (error) {
        console.error('Error detecting bias for manual topic:', error);
        // Continue anyway - manual topics can be added even if AI fails
      }
    } else {
      // If manual sentiment provided, set score based on it
      newTopic.sentiment_score =
        sentiment === 'left' ? -0.5 : sentiment === 'right' ? 0.5 : 0;
    }

    // Store in database
    const { data, error } = await supabaseAdmin
      .from('trending_topics')
      .insert(newTopic)
      .select()
      .single();

    if (error) {
      console.error('Error storing manual topic:', error);
      throw error;
    }

    console.log(`Stored manual topic: ${data.id}`);

    return NextResponse.json({
      success: true,
      topic: data,
    });
  } catch (error) {
    const err = error as Error;
    console.error('Manual topic addition error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

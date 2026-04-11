import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { pageId, sentimentBias } = body;

    if (!pageId) {
      return NextResponse.json(
        { error: 'pageId is required' },
        { status: 400 }
      );
    }

    if (!['left', 'right', 'neutral', null].includes(sentimentBias)) {
      return NextResponse.json(
        { error: 'sentimentBias must be "left", "right", "neutral", or null' },
        { status: 400 }
      );
    }

    // Update the page's sentiment_bias
    const { error } = await supabaseAdmin
      .from('facebook_pages')
      .update({ sentiment_bias: sentimentBias })
      .eq('page_id', pageId);

    if (error) {
      throw new Error(`Failed to update sentiment: ${error.message}`);
    }

    return NextResponse.json({
      success: true,
      message: `Updated sentiment to ${sentimentBias || 'none'}`,
    });
  } catch (error) {
    const err = error as Error;
    console.error('Update sentiment error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

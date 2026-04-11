import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/client';

export const runtime = 'edge';

interface TrackClickRequest {
  slug: string;
  utm_source?: string;
  utm_account?: string;
  utm_model?: string;
  utm_variant?: string;
  session_id: string;
  user_agent?: string;
  referrer?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body: TrackClickRequest = await request.json();
    const {
      slug,
      utm_source,
      utm_account,
      utm_model,
      utm_variant,
      session_id,
      user_agent,
      referrer,
    } = body;

    // Validate required fields
    if (!slug || !session_id) {
      return NextResponse.json(
        { error: 'Missing required fields: slug, session_id' },
        { status: 400 }
      );
    }

    // Create Supabase client (uses anon key, RLS allows public inserts)
    const supabase = createClient();

    // First, find the content by slug
    const { data: content, error: contentError } = await supabase
      .from('generated_content')
      .select('id')
      .eq('slug', slug)
      .eq('status', 'published')
      .single();

    if (contentError || !content) {
      console.error('[ClickTracker] Content not found for slug:', slug);
      return NextResponse.json({ error: 'Content not found' }, { status: 404 });
    }

    // Find the post that matches this content and UTM parameters
    // This allows us to attribute clicks to specific social media posts
    let post_id: string | null = null;

    if (utm_source && utm_account) {
      const { data: post, error: postError } = await supabase
        .from('posts')
        .select('id')
        .eq('content_id', content.id)
        .eq('utm_source', utm_source)
        .eq('utm_account', utm_account)
        .eq('status', 'posted')
        .maybeSingle();

      if (!postError && post) {
        post_id = post.id;
      }
    }

    // Insert click record
    const { data: click, error: clickError } = await supabase
      .from('clicks')
      .insert({
        post_id,
        session_id,
        user_agent: user_agent || request.headers.get('user-agent') || null,
        referrer: referrer || request.headers.get('referer') || null,
        utm_source,
        utm_account,
        utm_model,
        utm_variant,
        time_on_page: 0,
        scroll_depth: 0,
      })
      .select('id')
      .single();

    if (clickError) {
      console.error('[ClickTracker] Error inserting click:', clickError);
      return NextResponse.json(
        { error: 'Failed to record click' },
        { status: 500 }
      );
    }

    console.log('[ClickTracker] Click recorded:', {
      click_id: click.id,
      post_id,
      slug,
      utm_source,
      utm_account,
    });

    return NextResponse.json({
      success: true,
      click_id: click.id,
      post_id,
    });
  } catch (error) {
    console.error('[ClickTracker] Error tracking click:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Failed to track click',
      },
      { status: 500 }
    );
  }
}

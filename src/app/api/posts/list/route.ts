import { supabaseAdmin } from '@/lib/supabase';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const { data: posts, error } = await supabaseAdmin
      .from('posts')
      .select(
        `
        id,
        platform,
        account_name,
        post_url,
        platform_post_id,
        status,
        posted_at,
        created_at,
        generated_content (
          headline,
          slug,
          image_url
        )
      `
      )
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Failed to fetch posts:', error);
      return NextResponse.json(
        { error: 'Failed to fetch posts' },
        { status: 500 }
      );
    }

    return NextResponse.json(posts || []);
  } catch (error) {
    const err = error as Error;
    console.error('List posts API error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

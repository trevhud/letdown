import { container } from '@/lib/di-container';
import { FacebookPoster } from '@/services/social/FacebookPoster';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { contentId, pageId } = await request.json();

    if (!contentId) {
      return NextResponse.json(
        { error: 'contentId is required' },
        { status: 400 }
      );
    }

    // Get FacebookPoster from DI container
    const fbPoster = container.resolve<FacebookPoster>('FacebookPoster');

    // Post to Facebook
    const result = await fbPoster.post({ contentId, pageId });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Failed to post to Facebook' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      postUrl: result.postUrl,
      platformPostId: result.platformPostId,
    });
  } catch (error) {
    const err = error as Error;
    console.error('Social post API error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { postId } = await request.json();

    if (!postId) {
      return NextResponse.json(
        { error: 'postId is required' },
        { status: 400 }
      );
    }

    // Get the post from database
    const { data: post, error: fetchError } = await supabaseAdmin
      .from('posts')
      .select('platform_post_id, page_id, platform')
      .eq('id', postId)
      .single();

    if (fetchError || !post) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    // Only support Facebook for now
    if (post.platform !== 'facebook') {
      return NextResponse.json(
        { error: 'Only Facebook posts can be deleted via API' },
        { status: 400 }
      );
    }

    if (!post.platform_post_id || !post.page_id) {
      return NextResponse.json(
        { error: 'Post missing platform_post_id or page_id' },
        { status: 400 }
      );
    }

    // Get the Facebook page access token
    const { data: page, error: pageError } = await supabaseAdmin
      .from('facebook_pages')
      .select('access_token')
      .eq('page_id', post.page_id)
      .single();

    if (pageError || !page) {
      return NextResponse.json(
        { error: 'Facebook page not found' },
        { status: 404 }
      );
    }

    // Delete from Facebook
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${post.platform_post_id}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${page.access_token}`,
        },
      }
    );

    if (!response.ok) {
      const fbError = await response.json();
      console.error('Facebook delete error:', fbError);
      return NextResponse.json(
        { error: fbError.error?.message || 'Failed to delete from Facebook' },
        { status: response.status }
      );
    }

    // Delete from our database
    const { error: deleteError } = await supabaseAdmin
      .from('posts')
      .delete()
      .eq('id', postId);

    if (deleteError) {
      console.error('Database delete error:', deleteError);
      return NextResponse.json(
        { error: 'Failed to delete from database' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    const err = error as Error;
    console.error('Delete post API error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

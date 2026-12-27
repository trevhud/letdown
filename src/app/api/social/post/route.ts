import { container } from '@/lib/di-container';
import { FacebookPoster } from '@/services/social/FacebookPoster';
import { getDB } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { contentId, pageId } = (await request.json()) as {
      contentId?: string;
      pageId?: string;
    };

    if (!contentId) {
      return NextResponse.json(
        { error: 'contentId is required' },
        { status: 400 }
      );
    }

    const fbPoster = container.resolve<FacebookPoster>('FacebookPoster');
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
    const { postId } = (await request.json()) as { postId?: string };

    if (!postId) {
      return NextResponse.json(
        { error: 'postId is required' },
        { status: 400 }
      );
    }

    const db = await getDB();
    const post = await db
      .prepare('SELECT platform_post_id, page_id, platform FROM posts WHERE id = ?')
      .bind(postId)
      .first<{
        platform_post_id: string | null;
        page_id: string | null;
        platform: string;
      }>();

    if (!post) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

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

    const page = await db
      .prepare('SELECT access_token FROM facebook_pages WHERE page_id = ?')
      .bind(post.page_id)
      .first<{ access_token: string }>();

    if (!page) {
      return NextResponse.json(
        { error: 'Facebook page not found' },
        { status: 404 }
      );
    }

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
      const fbError = (await response.json()) as { error?: { message?: string } };
      return NextResponse.json(
        { error: fbError.error?.message || 'Failed to delete from Facebook' },
        { status: response.status }
      );
    }

    await db.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
    return NextResponse.json({ success: true });
  } catch (error) {
    const err = error as Error;
    console.error('Delete post API error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

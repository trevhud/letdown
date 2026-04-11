import { NextRequest, NextResponse } from 'next/server';
import { container } from '@/lib/di-container';
import { FacebookPoster } from '@/services/social/FacebookPoster';

// Verify API secret
function verifyApiSecret(request: NextRequest): boolean {
  const apiSecret = request.headers.get('x-api-secret');
  const expectedSecret = process.env.CRON_SECRET;

  if (!expectedSecret) {
    console.warn('[PostSingle] CRON_SECRET not configured');
    return false;
  }

  return apiSecret === expectedSecret;
}

// POST /api/social/post-single
// Posts a single piece of content to Facebook
export async function POST(request: NextRequest) {
  try {
    // Verify API secret
    if (!verifyApiSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { contentId, pageId } = body;

    if (!contentId) {
      return NextResponse.json(
        { error: 'contentId is required' },
        { status: 400 }
      );
    }

    console.log(
      `[PostSingle] Posting content: ${contentId}${pageId ? ` to page: ${pageId}` : ''}`
    );

    // Get FacebookPoster from DI container
    const fbPoster = container.resolve<FacebookPoster>('FacebookPoster');

    // Post the content (with optional pageId for specific page assignment)
    const postResult = await fbPoster.post({ contentId, pageId });

    if (postResult.success) {
      console.log(`[PostSingle] Successfully posted: ${contentId}`);
      return NextResponse.json({
        success: true,
        contentId,
        postUrl: postResult.postUrl,
        platformPostId: postResult.platformPostId,
      });
    } else {
      console.error(`[PostSingle] Failed to post: ${postResult.error}`);
      return NextResponse.json(
        {
          success: false,
          contentId,
          error: postResult.error,
        },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('[PostSingle] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : 'Failed to post content',
      },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getDB, type FacebookPageRow } from '@/lib/db';
import { container } from '@/lib/di-container';
import { FacebookPoster } from '@/services/social/FacebookPoster';

function verifyApiSecret(request: NextRequest): boolean {
  const apiSecret = request.headers.get('x-api-secret');
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    console.warn('[Autopost] CRON_SECRET not configured');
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
      triggered_by?: string;
    };
    const batchSize = body.batch_size ?? 1;

    const db = await getDB();
    const { results: approvedContent } = await db
      .prepare(
        "SELECT id, headline FROM generated_content WHERE status = 'approved' ORDER BY created_at ASC LIMIT ?"
      )
      .bind(batchSize)
      .all<{ id: string; headline: string }>();

    if (!approvedContent || approvedContent.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No approved content to post',
        posted: 0,
      });
    }

    const { results: pages } = await db
      .prepare(
        `SELECT * FROM facebook_pages
         WHERE status = 'active'
         ORDER BY last_post_at IS NOT NULL, last_post_at ASC
         LIMIT ?`
      )
      .bind(approvedContent.length)
      .all<FacebookPageRow>();

    if (!pages || pages.length === 0) {
      return NextResponse.json({
        success: false,
        message: 'No active Facebook pages available',
        posted: 0,
      });
    }

    const fbPoster = container.resolve<FacebookPoster>('FacebookPoster');
    const settled = await Promise.allSettled(
      approvedContent.map(async (content, index) => {
        const assignedPage = pages[index % pages.length];
        const res = await fbPoster.post({
          contentId: content.id,
          pageId: assignedPage.page_id,
        });
        return {
          contentId: content.id,
          headline: content.headline,
          pageName: assignedPage.page_name,
          success: res.success,
          postUrl: res.postUrl,
          error: res.error,
        };
      })
    );

    const finalResults = settled.map(r =>
      r.status === 'fulfilled'
        ? r.value
        : { success: false, error: 'Promise rejected' }
    );
    const successCount = finalResults.filter(r => r.success).length;

    return NextResponse.json({
      success: true,
      message: `Posted ${successCount} of ${approvedContent.length} items`,
      posted: successCount,
      results: finalResults,
    });
  } catch (error) {
    console.error('[Autopost] Error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to process autopost job',
      },
      { status: 500 }
    );
  }
}

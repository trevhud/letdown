import { NextRequest, NextResponse } from 'next/server';
import { getDB, type FacebookPageRow } from '@/lib/db';
import { WarmupPostService } from '@/services/facebook/WarmupPostService';

function verifyApiSecret(request: NextRequest): boolean {
  const apiSecret = request.headers.get('x-api-secret');
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    console.warn('[FB Warmup] CRON_SECRET not configured');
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
    const batchSize =
      typeof body.batch_size === 'number' && body.batch_size > 0
        ? Math.floor(body.batch_size)
        : 2;

    const db = await getDB();
    const { results: pages } = await db
      .prepare(
        `SELECT * FROM facebook_pages
         WHERE status = 'active'
           AND cohort = 'warmup'
           AND (last_warmup_at IS NULL OR last_warmup_at < datetime('now', '-12 hours'))
         ORDER BY last_warmup_at IS NOT NULL, last_warmup_at ASC
         LIMIT ?`
      )
      .bind(batchSize)
      .all<FacebookPageRow>();

    if (!pages || pages.length === 0) {
      return NextResponse.json({
        success: true,
        posted: 0,
        results: [],
      });
    }

    const warmupService = new WarmupPostService();
    const settled = await Promise.allSettled(
      pages.map(async page => {
        const res = await warmupService.postWarmup({
          page_id: page.page_id,
          page_name: page.page_name,
          access_token: page.access_token,
          sentiment_bias: page.sentiment_bias,
        });
        return {
          pageId: page.page_id,
          pageName: page.page_name,
          success: res.success,
          fbPostId: res.fbPostId,
          message: res.message,
          error: res.error,
        };
      })
    );

    const results = settled.map(r =>
      r.status === 'fulfilled'
        ? r.value
        : {
            success: false,
            error:
              r.reason instanceof Error ? r.reason.message : 'Promise rejected',
          }
    );
    const posted = results.filter(r => r.success).length;

    return NextResponse.json({
      success: true,
      posted,
      results,
    });
  } catch (error) {
    console.error('[FB Warmup] Error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to process fb-warmup job',
      },
      { status: 500 }
    );
  }
}

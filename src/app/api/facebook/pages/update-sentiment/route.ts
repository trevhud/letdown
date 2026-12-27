import { getDB } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      pageId?: string;
      sentimentBias?: string | null;
    };
    const { pageId, sentimentBias } = body;

    if (!pageId) {
      return NextResponse.json(
        { error: 'pageId is required' },
        { status: 400 }
      );
    }

    if (!['left', 'right', null].includes(sentimentBias ?? null)) {
      return NextResponse.json(
        { error: 'sentimentBias must be "left", "right", or null' },
        { status: 400 }
      );
    }

    const db = await getDB();
    await db
      .prepare('UPDATE facebook_pages SET sentiment_bias = ? WHERE page_id = ?')
      .bind(sentimentBias ?? null, pageId)
      .run();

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

import { getDB } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      pageId?: string;
      status?: string;
    };
    const { pageId, status } = body;

    if (!pageId) {
      return NextResponse.json(
        { error: 'pageId is required' },
        { status: 400 }
      );
    }

    if (
      !status ||
      !['active', 'banned', 'rate_limited', 'disabled'].includes(status)
    ) {
      return NextResponse.json(
        {
          error:
            'status must be "active", "banned", "rate_limited", or "disabled"',
        },
        { status: 400 }
      );
    }

    const db = await getDB();
    await db
      .prepare('UPDATE facebook_pages SET status = ? WHERE page_id = ?')
      .bind(status, pageId)
      .run();

    return NextResponse.json({
      success: true,
      message: `Updated status to ${status}`,
    });
  } catch (error) {
    const err = error as Error;
    console.error('Update status error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

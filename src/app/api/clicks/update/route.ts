import { NextRequest, NextResponse } from 'next/server';
import { getDB } from '@/lib/db';

interface UpdateClickRequest {
  click_id: string;
  time_on_page?: number;
  scroll_depth?: number;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as UpdateClickRequest;
    const { click_id, time_on_page, scroll_depth } = body;

    if (!click_id) {
      return NextResponse.json(
        { error: 'Missing required field: click_id' },
        { status: 400 }
      );
    }

    if (time_on_page === undefined && scroll_depth === undefined) {
      return NextResponse.json(
        { error: 'Must provide at least one metric to update' },
        { status: 400 }
      );
    }

    const db = await getDB();
    const sets: string[] = [];
    const params: unknown[] = [];

    if (time_on_page !== undefined) {
      sets.push('time_on_page = ?');
      params.push(Math.floor(time_on_page));
    }
    if (scroll_depth !== undefined) {
      sets.push('scroll_depth = ?');
      params.push(Math.min(100, Math.max(0, Math.floor(scroll_depth))));
    }
    params.push(click_id);

    await db
      .prepare(`UPDATE clicks SET ${sets.join(', ')} WHERE id = ?`)
      .bind(...params)
      .run();

    return NextResponse.json({ success: true, click_id });
  } catch (error) {
    console.error('[ClickTracker] Error updating click:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to update click',
      },
      { status: 500 }
    );
  }
}

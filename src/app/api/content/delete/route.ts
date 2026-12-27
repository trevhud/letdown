import { getDB } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { contentId } = (await request.json()) as { contentId?: string };

    if (!contentId) {
      return NextResponse.json(
        { error: 'Content ID is required' },
        { status: 400 }
      );
    }

    const db = await getDB();
    await db
      .prepare('DELETE FROM generated_content WHERE id = ?')
      .bind(contentId)
      .run();

    return NextResponse.json({ success: true });
  } catch (error) {
    const err = error as Error;
    console.error('[DELETE] Error deleting content:', err.message);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

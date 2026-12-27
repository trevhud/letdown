import { getDB, hydrateContent, nowIso } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request.headers);
    const { contentId } = (await request.json()) as { contentId: string };
    const db = await getDB();

    await db
      .prepare(
        "UPDATE generated_content SET status = 'approved', reviewed_at = ?, reviewed_by = ? WHERE id = ?"
      )
      .bind(nowIso(), user?.email || 'admin', contentId)
      .run();

    const row = await db
      .prepare('SELECT * FROM generated_content WHERE id = ?')
      .bind(contentId)
      .first<Record<string, unknown>>();

    return NextResponse.json({ success: true, content: hydrateContent(row) });
  } catch (error) {
    const err = error as Error;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

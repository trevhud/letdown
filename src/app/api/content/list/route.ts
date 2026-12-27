import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getDB } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request.headers);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const status = request.nextUrl.searchParams.get('status') || 'approved';
    const db = await getDB();
    const { results } = await db
      .prepare(
        'SELECT id, headline, slug, image_url, created_at, status FROM generated_content WHERE status = ? ORDER BY created_at ASC'
      )
      .bind(status)
      .all();

    return NextResponse.json(results || []);
  } catch (error) {
    const err = error as Error;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

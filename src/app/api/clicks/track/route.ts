import { NextRequest, NextResponse } from 'next/server';
import { getDB, newId, nowIso } from '@/lib/db';

interface TrackClickRequest {
  slug: string;
  utm_source?: string;
  utm_account?: string;
  utm_model?: string;
  utm_variant?: string;
  session_id: string;
  user_agent?: string;
  referrer?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as TrackClickRequest;
    const {
      slug,
      utm_source,
      utm_account,
      utm_model,
      utm_variant,
      session_id,
      user_agent,
      referrer,
    } = body;

    if (!slug || !session_id) {
      return NextResponse.json(
        { error: 'Missing required fields: slug, session_id' },
        { status: 400 }
      );
    }

    const db = await getDB();
    const content = await db
      .prepare(
        "SELECT id FROM generated_content WHERE slug = ? AND status = 'published' LIMIT 1"
      )
      .bind(slug)
      .first<{ id: string }>();

    if (!content) {
      return NextResponse.json({ error: 'Content not found' }, { status: 404 });
    }

    let post_id: string | null = null;
    if (utm_source && utm_account) {
      const post = await db
        .prepare(
          `SELECT id FROM posts
           WHERE content_id = ? AND utm_source = ? AND utm_account = ? AND status = 'posted'
           LIMIT 1`
        )
        .bind(content.id, utm_source, utm_account)
        .first<{ id: string }>();
      if (post) post_id = post.id;
    }

    const clickId = newId();
    await db
      .prepare(
        `INSERT INTO clicks (
           id, post_id, clicked_at, session_id, user_agent, referrer,
           utm_source, utm_account, utm_model, utm_variant, time_on_page, scroll_depth
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`
      )
      .bind(
        clickId,
        post_id,
        nowIso(),
        session_id,
        user_agent || request.headers.get('user-agent') || null,
        referrer || request.headers.get('referer') || null,
        utm_source || null,
        utm_account || null,
        utm_model || null,
        utm_variant || null
      )
      .run();

    return NextResponse.json({
      success: true,
      click_id: clickId,
      post_id,
    });
  } catch (error) {
    console.error('[ClickTracker] Error tracking click:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Failed to track click',
      },
      { status: 500 }
    );
  }
}

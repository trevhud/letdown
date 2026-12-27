import { getDB } from '@/lib/db';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const db = await getDB();
    const { results } = await db
      .prepare(
        `SELECT p.id, p.platform, p.account_name, p.post_url, p.platform_post_id,
                p.status, p.posted_at, p.created_at,
                gc.headline as gc_headline, gc.slug as gc_slug, gc.image_url as gc_image_url
         FROM posts p
         LEFT JOIN generated_content gc ON gc.id = p.content_id
         ORDER BY p.created_at DESC`
      )
      .all<{
        id: string;
        platform: string;
        account_name: string;
        post_url: string | null;
        platform_post_id: string | null;
        status: string;
        posted_at: string | null;
        created_at: string | null;
        gc_headline: string | null;
        gc_slug: string | null;
        gc_image_url: string | null;
      }>();

    const posts = (results || []).map(r => ({
      id: r.id,
      platform: r.platform,
      account_name: r.account_name,
      post_url: r.post_url,
      platform_post_id: r.platform_post_id,
      status: r.status,
      posted_at: r.posted_at,
      created_at: r.created_at,
      generated_content: r.gc_headline
        ? {
            headline: r.gc_headline,
            slug: r.gc_slug,
            image_url: r.gc_image_url,
          }
        : null,
    }));

    return NextResponse.json(posts);
  } catch (error) {
    const err = error as Error;
    console.error('List posts API error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

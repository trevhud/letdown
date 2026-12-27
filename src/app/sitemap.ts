import { MetadataRoute } from 'next';
import { getDB } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org';

  let contentPages: MetadataRoute.Sitemap = [];
  try {
    const db = await getDB();
    const { results } = await db
      .prepare(
        "SELECT slug, created_at FROM generated_content WHERE status = 'published' AND slug IS NOT NULL ORDER BY created_at DESC"
      )
      .all<{ slug: string; created_at: string | null }>();

    contentPages = (results || []).map(content => ({
      url: `${baseUrl}/${content.slug}`,
      lastModified: content.created_at
        ? new Date(content.created_at)
        : new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }));
  } catch (err) {
    console.error('[sitemap] Failed to fetch published content:', err);
  }

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${baseUrl}/stories`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/transparency`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/donate`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    ...contentPages,
  ];
}

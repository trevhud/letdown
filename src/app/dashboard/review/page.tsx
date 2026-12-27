import { getSessionUser } from '@/lib/auth';
import { getDB, hydrateContent } from '@/lib/db';
import { redirect } from 'next/navigation';
import { ReviewPageClient } from './ReviewPageClient';
import type { ContentCardData } from '@/components/ContentCard';

export const dynamic = 'force-dynamic';

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getSessionUser();

  if (!user) {
    redirect('/login');
  }

  const params = await searchParams;
  const tab = params.tab || 'pending';

  const statusMap: Record<string, string> = {
    pending: 'pending',
    approved: 'approved',
    published: 'published',
  };

  const status = statusMap[tab] || 'pending';

  const db = await getDB();
  const { results } = await db
    .prepare(
      'SELECT * FROM generated_content WHERE status = ? ORDER BY created_at DESC'
    )
    .bind(status)
    .all<Record<string, unknown>>();

  const content = (results || [])
    .map(r => hydrateContent(r))
    .filter((c): c is NonNullable<typeof c> => c !== null) as unknown as ContentCardData[];

  return (
    <ReviewPageClient
      initialContent={content}
      initialTab={tab}
      user={user}
    />
  );
}

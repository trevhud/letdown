import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { ReviewPageClient } from './ReviewPageClient';

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const params = await searchParams;
  const tab = params.tab || 'pending';

  // Fetch content based on status
  const statusMap: Record<string, string[]> = {
    pending: ['pending'],
    approved: ['approved'],
    published: ['published'],
  };

  const statuses = statusMap[tab] || ['pending'];

  const { data: content, error } = await supabase
    .from('generated_content')
    .select('*, trending_topics(*)')
    .in('status', statuses)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching content:', error);
  }

  return (
    <ReviewPageClient
      initialContent={content || []}
      initialTab={tab}
      user={user}
    />
  );
}

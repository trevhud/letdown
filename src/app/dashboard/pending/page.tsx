import { redirect } from 'next/navigation';

export default function PendingContentPage() {
  // Redirect to new review page
  redirect('/dashboard/review?tab=pending');
}

import { getDB, type FacebookPageRow } from '@/lib/db';
import Link from 'next/link';
import FacebookPagesClient from './FacebookPagesClient';

export const dynamic = 'force-dynamic';

export default async function FacebookPagesPage() {
  const db = await getDB();
  const { results: fetchedPages } = await db
    .prepare(
      'SELECT page_id, page_name, category, sentiment_bias, status, posts_count, created_at, last_post_at FROM facebook_pages'
    )
    .all<
      Pick<
        FacebookPageRow,
        | 'page_id'
        | 'page_name'
        | 'category'
        | 'sentiment_bias'
        | 'status'
        | 'posts_count'
        | 'created_at'
        | 'last_post_at'
      >
    >();

  // Sort: active pages first, then by creation date
  const pages = fetchedPages?.sort((a, b) => {
    // First sort by status: active before disabled
    if (a.status === 'active' && b.status !== 'active') return -1;
    if (a.status !== 'active' && b.status === 'active') return 1;

    // Then sort by created_at descending (newest first)
    const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
    return dateB - dateA;
  });

  return (
    <div className="max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="mb-12">
        <Link
          href="/dashboard"
          className="px-6 py-3 bg-white/80 backdrop-blur-sm rounded-xl hover:bg-white border border-gray-200 hover:border-purple-300 hover:shadow-lg transition-all duration-300 font-bold text-gray-700 inline-block mb-6"
        >
          ← Back to Dashboard
        </Link>
        <h2 className="text-4xl font-black bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent mb-3">
          Facebook Pages
        </h2>
        <p className="text-xl text-gray-700">
          Create and manage Facebook pages with AI-generated content
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-12">
        <div className="group bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-blue-100 hover:border-blue-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
          <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-3">
            Total Pages
          </h3>
          <p className="text-5xl font-black text-gray-900 group-hover:text-blue-600 transition-colors">
            {pages?.length || 0}
          </p>
        </div>
        <div className="group bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-green-100 hover:border-green-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
          <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-3">
            Active Pages
          </h3>
          <p className="text-5xl font-black text-green-600 group-hover:scale-110 transition-transform">
            {pages?.filter(p => p.status === 'active').length || 0}
          </p>
        </div>
        <div className="group bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-purple-100 hover:border-purple-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
          <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-3">
            Total Posts
          </h3>
          <p className="text-5xl font-black text-gray-900 group-hover:text-purple-600 transition-colors">
            {pages?.reduce((sum, p) => sum + (p.posts_count || 0), 0) || 0}
          </p>
        </div>
        <div className="group bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-orange-100 hover:border-orange-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
          <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-3">
            Left / Right
          </h3>
          <p className="text-3xl font-black text-gray-900 group-hover:text-orange-600 transition-colors">
            <span className="text-blue-600">
              {pages?.filter(p => p.sentiment_bias === 'left').length || 0}
            </span>
            {' / '}
            <span className="text-red-600">
              {pages?.filter(p => p.sentiment_bias === 'right').length || 0}
            </span>
          </p>
        </div>
      </div>

      {/* Client Component with Interactive Buttons */}
      <FacebookPagesClient pages={pages || []} />
    </div>
  );
}

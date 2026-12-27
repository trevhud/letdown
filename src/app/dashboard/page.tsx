import { getDB, hydrateContent } from '@/lib/db';
import Link from 'next/link';
import { ContentCard, type ContentCardData } from '@/components/ContentCard';
import { ScheduleControl } from '@/components/ScheduleControl';
import { CollapsibleSection } from '@/components/CollapsibleSection';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const db = await getDB();
  const { results } = await db
    .prepare(
      "SELECT * FROM generated_content WHERE status = 'pending' ORDER BY created_at DESC"
    )
    .all<Record<string, unknown>>();
  const pendingContent = (results || [])
    .map(r => hydrateContent(r))
    .filter((c): c is NonNullable<typeof c> => c !== null) as unknown as ContentCardData[];

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header now in layout.tsx */}

      {/* Quick Actions */}
      <div className="mb-12 flex flex-wrap gap-4">
        <Link
          href="/dashboard/review"
          className="px-8 py-4 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-2xl font-bold hover:from-purple-700 hover:to-pink-700 hover:scale-105 transition-all duration-300 shadow-lg hover:shadow-xl"
        >
          Review Content
        </Link>
        <Link
          href="/dashboard/trending"
          className="px-8 py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-2xl font-bold hover:from-blue-700 hover:to-blue-800 hover:scale-105 transition-all duration-300 shadow-lg hover:shadow-xl"
        >
          Trending Topics
        </Link>
        <Link
          href="/test-generate"
          className="px-8 py-4 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-2xl font-bold hover:from-green-700 hover:to-green-800 hover:scale-105 transition-all duration-300 shadow-lg hover:shadow-xl"
        >
          Generate Content
        </Link>
        <Link
          href="/dashboard/facebook-pages"
          className="px-8 py-4 bg-gradient-to-r from-purple-600 to-purple-700 text-white rounded-2xl font-bold hover:from-purple-700 hover:to-purple-800 hover:scale-105 transition-all duration-300 shadow-lg hover:shadow-xl"
        >
          Facebook Pages
        </Link>
        <Link
          href="/dashboard/posts"
          className="px-8 py-4 bg-gradient-to-r from-orange-600 to-red-600 text-white rounded-2xl font-bold hover:from-orange-700 hover:to-red-700 hover:scale-105 transition-all duration-300 shadow-lg hover:shadow-xl"
        >
          Posts
        </Link>
        <Link
          href="/dashboard/analytics"
          className="px-8 py-4 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white rounded-2xl font-bold hover:from-indigo-700 hover:to-indigo-800 hover:scale-105 transition-all duration-300 shadow-lg hover:shadow-xl"
        >
          📊 Analytics
        </Link>
      </div>

      {/* Automation Schedules */}
      <CollapsibleSection
        title="Automation Schedules"
        defaultOpen={false}
        className="mb-12"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
          <ScheduleControl jobName="trending_fetch" />
          <ScheduleControl jobName="content_generation" />
          <ScheduleControl jobName="process_queue" />
          <ScheduleControl jobName="autopost" />
          <ScheduleControl jobName="facebook_page_creation" />
        </div>
      </CollapsibleSection>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
        {/* Metrics Cards */}
        <div className="group bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-blue-100 hover:border-blue-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
          <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-3">
            Total Clicks
          </h3>
          <p className="text-5xl font-black text-gray-900 group-hover:text-blue-600 transition-colors">
            0
          </p>
        </div>
        <div className="group bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-purple-100 hover:border-purple-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
          <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-3">
            Total Posts
          </h3>
          <p className="text-5xl font-black text-gray-900 group-hover:text-purple-600 transition-colors">
            0
          </p>
        </div>
        <div className="group bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-orange-100 hover:border-orange-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
          <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-3">
            Pending Review
          </h3>
          <p className="text-5xl font-black text-orange-600 group-hover:scale-110 transition-transform">
            {pendingContent?.length || 0}
          </p>
        </div>
      </div>

      {/* Review Queue */}
      <div className="bg-white/80 backdrop-blur-sm p-10 rounded-3xl shadow-xl border border-purple-100">
        <div className="flex justify-between items-center mb-8">
          <h2 className="text-4xl font-black bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
            Review Queue
          </h2>
          <Link
            href="/dashboard/review"
            className="px-6 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-xl font-bold hover:from-purple-700 hover:to-blue-700 hover:scale-105 transition-all duration-300 shadow-md"
          >
            View All →
          </Link>
        </div>
        {pendingContent && pendingContent.length > 0 ? (
          <div className="space-y-8">
            {pendingContent.slice(0, 3).map(content => (
              <ContentCard
                key={content.id}
                content={content}
                variant="review"
              />
            ))}
            {pendingContent.length > 3 && (
              <div className="text-center pt-4">
                <Link
                  href="/dashboard/review"
                  className="text-purple-600 font-bold hover:text-purple-700 transition-colors"
                >
                  + {pendingContent.length - 3} more items
                </Link>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xl text-gray-600">No content pending review.</p>
        )}
      </div>
    </div>
  );
}

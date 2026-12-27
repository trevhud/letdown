import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { getDB, hydrateContent, type GeneratedContentRow } from '@/lib/db';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Published Stories & Fact Checks | Letdown',
  description:
    'Browse every clickbait headline we have published alongside the factual breakdown, manipulation tactics, and verified sources.',
  alternates: {
    canonical: `${process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org'}/stories`,
  },
};

export default async function StoriesPage() {
  const db = await getDB();
  const { results } = await db
    .prepare(
      "SELECT * FROM generated_content WHERE status = 'published' AND slug IS NOT NULL ORDER BY created_at DESC"
    )
    .all<Record<string, unknown>>();

  const stories = (results || [])
    .map(r => hydrateContent(r))
    .filter((c): c is GeneratedContentRow => c !== null);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50 to-blue-50">
      <section className="relative bg-gradient-to-br from-purple-600/90 via-blue-600/90 to-indigo-700/90 text-white overflow-hidden">
        <div className="relative container mx-auto px-4 py-16 md:py-24 text-center">
          <Link
            href="/"
            className="inline-block mb-6 text-white/90 hover:text-white font-bold transition-colors"
          >
            ← Back to Home
          </Link>
          <h1 className="text-4xl md:text-6xl font-black mb-4 tracking-tight">
            Published Stories &amp; Fact Checks
          </h1>
          <p className="text-lg md:text-xl max-w-2xl mx-auto text-white/90 font-light">
            Every fabricated headline we&apos;ve posted to expose social media
            manipulation—paired with the real facts, tactics used, and verified
            sources.
          </p>
        </div>
      </section>

      <main className="container mx-auto px-4 py-12 md:py-16">
        <div className="max-w-6xl mx-auto">
          {stories.length === 0 ? (
            <p className="text-center text-gray-600 text-xl py-16">
              No published stories yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {stories.map(story => (
                <Link
                  key={story.id}
                  href={`/${story.slug}`}
                  className="group bg-white/85 backdrop-blur-sm rounded-2xl shadow-lg border border-purple-100 overflow-hidden hover:shadow-2xl hover:border-purple-300 transition-all duration-300 hover:-translate-y-1 flex flex-col"
                >
                  {story.image_url && (
                    <div className="relative w-full aspect-video bg-gray-100 overflow-hidden">
                      <Image
                        src={story.image_url}
                        alt={story.headline}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                      />
                    </div>
                  )}
                  <div className="p-6 flex-1 flex flex-col">
                    <div className="flex items-center gap-2 mb-3 text-xs font-bold uppercase tracking-wide">
                      <span
                        className={`px-2.5 py-1 rounded-full ${
                          story.sentiment === 'left'
                            ? 'bg-blue-100 text-blue-700'
                            : story.sentiment === 'right'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {story.sentiment}-leaning bait
                      </span>
                      {story.manipulation_tactics.length > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-700">
                          {story.manipulation_tactics.length} tactics
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl font-black text-gray-900 group-hover:text-purple-700 transition-colors mb-3 line-clamp-3">
                      {story.headline}
                    </h2>
                    {story.explainer_text && (
                      <p className="text-sm text-gray-600 line-clamp-3 mb-4 flex-1">
                        {story.explainer_text}
                      </p>
                    )}
                    <div className="text-xs text-gray-500 pt-3 border-t border-gray-100 flex items-center justify-between">
                      <span>
                        {story.created_at
                          ? new Date(story.created_at).toLocaleDateString(
                              'en-US',
                              {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              }
                            )
                          : ''}
                      </span>
                      <span className="font-bold text-purple-600 group-hover:translate-x-1 transition-transform">
                        Read reveal →
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

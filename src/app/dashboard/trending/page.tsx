import { getDB, hydrateTopic } from '@/lib/db';
import Link from 'next/link';
import { AddTopicForm } from './AddTopicForm';
import { FetchTrendingButton } from './FetchTrendingButton';

export const dynamic = 'force-dynamic';

export default async function TrendingTopicsPage() {
  const db = await getDB();
  const { results } = await db
    .prepare('SELECT * FROM trending_topics ORDER BY fetched_at DESC LIMIT 50')
    .all<Record<string, unknown>>();
  const topics = (results || [])
    .map(r => hydrateTopic(r))
    .filter((t): t is NonNullable<typeof t> => t !== null);

  return (
    <div className="max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-12 gap-6">
        <div>
          <h2 className="text-4xl font-black bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
            Trending Topics
          </h2>
          <p className="text-xl text-gray-700 mt-3">
            Monitor and manage topics for content generation
          </p>
        </div>
        <Link
          href="/dashboard"
          className="px-6 py-3 bg-white/80 backdrop-blur-sm rounded-xl hover:bg-white border border-gray-200 hover:border-purple-300 hover:shadow-lg transition-all duration-300 font-bold text-gray-700"
        >
          ← Back to Dashboard
        </Link>
      </div>

      {/* Fetch Trending Button */}
      <div className="bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-blue-100 mb-8">
        <h2 className="text-3xl font-black mb-4 text-gray-900">
          Fetch Latest Trends
        </h2>
        <p className="text-lg text-gray-700 mb-6">
          Fetch from 10 sources including fact-checkers, partisan news, and
          social media
        </p>
        <FetchTrendingButton />
      </div>

      {/* Manual Topic Entry */}
      <div className="bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-purple-100 mb-8">
        <h2 className="text-3xl font-black mb-4 text-gray-900">
          Add Topic Manually
        </h2>
        <AddTopicForm />
      </div>

      {/* Topics List */}
      <div className="bg-white/80 backdrop-blur-sm p-10 rounded-3xl shadow-xl border border-purple-100">
        <h2 className="text-4xl font-black mb-8 bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
          Recent Topics
        </h2>
        {topics && topics.length > 0 ? (
          <div className="space-y-6">
            {topics.map(topic => (
              <div
                key={topic.id}
                className="bg-white/60 backdrop-blur-sm border border-gray-200 rounded-2xl p-6 hover:border-purple-300 hover:shadow-lg transition-all duration-300 hover:-translate-y-1"
              >
                <div className="flex flex-col lg:flex-row justify-between items-start gap-6">
                  <div className="flex-1">
                    <h3 className="text-2xl font-black mb-4 text-gray-900">
                      {topic.topic}
                    </h3>

                    {/* Contention & Type Badges */}
                    <div className="flex flex-wrap gap-2 mb-4">
                      {topic.contention_score !== null &&
                        topic.contention_score !== undefined && (
                          <span
                            className={`px-3 py-1 rounded-full text-sm font-bold ${
                              topic.contention_score >= 80
                                ? 'bg-red-100 text-red-700'
                                : topic.contention_score >= 60
                                  ? 'bg-orange-100 text-orange-700'
                                  : topic.contention_score >= 40
                                    ? 'bg-yellow-100 text-yellow-700'
                                    : 'bg-green-100 text-green-700'
                            }`}
                          >
                            🔥 {topic.contention_score} Contention
                          </span>
                        )}

                      {topic.contention_type && (
                        <span
                          className={`px-3 py-1 rounded-full text-sm font-bold ${
                            topic.contention_type === 'clickbait'
                              ? 'bg-pink-100 text-pink-700'
                              : topic.contention_type === 'conspiracy'
                                ? 'bg-purple-100 text-purple-700'
                                : topic.contention_type === 'partisan'
                                  ? 'bg-blue-100 text-blue-700'
                                  : topic.contention_type === 'mainstream'
                                    ? 'bg-gray-100 text-gray-700'
                                    : 'bg-green-100 text-green-700'
                          }`}
                        >
                          🏷️ {topic.contention_type}
                        </span>
                      )}

                      {topic.is_debunked && (
                        <span className="px-3 py-1 rounded-full text-sm font-bold bg-red-100 text-red-700">
                          ✅ Debunked
                        </span>
                      )}
                    </div>

                    {/* Manipulation Tactics */}
                    {(topic.has_emotional_triggers ||
                      topic.has_absolutes ||
                      topic.has_us_vs_them) && (
                      <div className="flex flex-wrap gap-2 mb-4">
                        {topic.has_emotional_triggers && (
                          <span className="px-2 py-1 rounded text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            🚨 Emotional Triggers
                          </span>
                        )}
                        {topic.has_absolutes && (
                          <span className="px-2 py-1 rounded text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            ⚡ Absolutes
                          </span>
                        )}
                        {topic.has_us_vs_them && (
                          <span className="px-2 py-1 rounded text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            👥 Us-vs-Them
                          </span>
                        )}
                      </div>
                    )}

                    {/* Stats Row */}
                    <div className="flex flex-wrap gap-6 text-base text-gray-700">
                      <span>
                        <span className="font-bold text-gray-900">Source:</span>{' '}
                        <span className="text-gray-800">{topic.source}</span>
                      </span>
                      <span>
                        <span className="font-bold text-gray-900">
                          Engagement:
                        </span>{' '}
                        <span className="font-bold">
                          {topic.engagement_score}
                        </span>
                      </span>
                      {topic.sentiment_bias && (
                        <span>
                          <span className="font-bold text-gray-900">Bias:</span>{' '}
                          <span
                            className={`font-black ${
                              topic.sentiment_bias === 'left'
                                ? 'text-blue-600'
                                : topic.sentiment_bias === 'right'
                                  ? 'text-red-600'
                                  : 'text-gray-600'
                            }`}
                          >
                            {topic.sentiment_bias}
                          </span>
                          {topic.sentiment_score !== null && (
                            <span className="ml-1 text-gray-600">
                              ({topic.sentiment_score.toFixed(2)})
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500 mt-3">
                      Fetched:{' '}
                      {new Date(topic.fetched_at || '').toLocaleString()}
                    </p>
                  </div>
                  <Link
                    href={`/test-generate?topic=${encodeURIComponent(topic.topic)}&sentiment=${topic.sentiment_bias || 'neutral'}`}
                    className="px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl font-bold hover:from-blue-700 hover:to-blue-800 hover:scale-105 transition-all duration-300 shadow-md whitespace-nowrap"
                  >
                    Generate Content
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xl text-gray-600">
            No trending topics yet. Click &quot;Fetch Trending Topics&quot;
            above to get started.
          </p>
        )}
      </div>
    </div>
  );
}

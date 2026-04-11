'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';

interface ApprovedContent {
  id: string;
  headline: string;
  slug: string;
  image_url: string | null;
  created_at: string;
}

export default function PostPage() {
  const [approvedContent, setApprovedContent] = useState<ApprovedContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState<string | null>(null);
  const [results, setResults] = useState<{
    [key: string]: { success: boolean; error?: string; postUrl?: string };
  }>({});

  useEffect(() => {
    fetchApprovedContent();
  }, []);

  const fetchApprovedContent = async () => {
    try {
      const response = await fetch('/api/content/list?status=approved');
      if (response.ok) {
        const data = await response.json();
        setApprovedContent(data);
      }
    } catch (error) {
      console.error('Failed to fetch approved content:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePost = async (contentId: string) => {
    setPosting(contentId);
    try {
      const response = await fetch('/api/social/post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contentId,
          platforms: ['facebook'],
        }),
      });

      const data = await response.json();

      setResults(prev => ({
        ...prev,
        [contentId]: {
          success: data.success,
          error: data.error,
          postUrl: data.results?.facebook?.postUrl,
        },
      }));

      if (data.success) {
        // Remove from list after successful post
        setApprovedContent(prev => prev.filter(c => c.id !== contentId));
      }
    } catch (error) {
      setResults(prev => ({
        ...prev,
        [contentId]: {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        },
      }));
    } finally {
      setPosting(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50 to-blue-50 p-8">
        <div className="max-w-6xl mx-auto">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/3 mb-8"></div>
            <div className="space-y-4">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-32 bg-gray-200 rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50 to-blue-50 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-5xl font-black mb-2 bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
              Manual Posting
            </h1>
            <p className="text-gray-600">Test posting to Facebook manually</p>
          </div>
          <Link
            href="/dashboard"
            className="px-6 py-3 bg-gradient-to-r from-gray-600 to-gray-700 text-white rounded-xl font-bold hover:from-gray-700 hover:to-gray-800 transition-all duration-300 shadow-lg"
          >
            Back to Dashboard
          </Link>
        </div>

        {/* Approved Content List */}
        {approvedContent.length === 0 ? (
          <div className="bg-white/80 backdrop-blur-sm p-12 rounded-3xl shadow-xl border border-purple-100 text-center">
            <p className="text-xl text-gray-600">
              No approved content available for posting
            </p>
            <Link
              href="/dashboard"
              className="inline-block mt-6 text-purple-600 font-bold hover:text-purple-700"
            >
              Go to Review Queue
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {approvedContent.map(content => (
              <div
                key={content.id}
                className="bg-white/80 backdrop-blur-sm p-6 rounded-2xl shadow-lg border border-purple-100 hover:shadow-xl transition-all duration-300"
              >
                <div className="flex items-start gap-6">
                  {/* Image */}
                  {content.image_url && (
                    <div className="relative w-32 h-32 flex-shrink-0 rounded-xl overflow-hidden">
                      <Image
                        src={content.image_url}
                        alt={content.headline}
                        fill
                        className="object-cover"
                        sizes="128px"
                      />
                    </div>
                  )}

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-xl font-bold text-gray-900 mb-2 line-clamp-2">
                      {content.headline}
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Landing page:{' '}
                      <span className="font-mono text-purple-600">
                        /{content.slug}
                      </span>
                    </p>

                    {/* Result */}
                    {results[content.id] && (
                      <div
                        className={`mb-4 p-3 rounded-lg ${
                          results[content.id].success
                            ? 'bg-green-50 border border-green-200'
                            : 'bg-red-50 border border-red-200'
                        }`}
                      >
                        {results[content.id].success ? (
                          <div>
                            <p className="text-green-700 font-bold">
                              ✓ Posted successfully!
                            </p>
                            {results[content.id].postUrl && (
                              <a
                                href={results[content.id].postUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sm text-green-600 hover:text-green-800 underline"
                              >
                                View on Facebook
                              </a>
                            )}
                          </div>
                        ) : (
                          <p className="text-red-700">
                            <span className="font-bold">✗ Failed:</span>{' '}
                            {results[content.id].error}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Action Button */}
                    <button
                      onClick={() => handlePost(content.id)}
                      disabled={posting === content.id || !!results[content.id]}
                      className="px-6 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-xl font-bold hover:from-purple-700 hover:to-blue-700 hover:scale-105 transition-all duration-300 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                    >
                      {posting === content.id ? (
                        <span className="flex items-center gap-2">
                          <svg
                            className="animate-spin h-5 w-5"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              className="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              strokeWidth="4"
                            ></circle>
                            <path
                              className="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            ></path>
                          </svg>
                          Posting...
                        </span>
                      ) : results[content.id] ? (
                        results[content.id].success ? (
                          'Posted'
                        ) : (
                          'Failed'
                        )
                      ) : (
                        'Post to Facebook'
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

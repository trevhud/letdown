'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function FetchTrendingButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const handleFetch = async () => {
    setLoading(true);
    setResult(null);

    try {
      const response = await fetch('/api/trending/fetch', {
        method: 'POST',
      });

      const data = await response.json();

      if (data.success) {
        const stats = [
          `📡 Fetched: ${data.topicsFetched || data.topicsFound || 0}`,
          `🔥 Contention: ${data.topicsAfterContention || '?'}`,
          `🧠 AI Filtered: ${data.topicsAfterAI || '?'}`,
          `✅ Stored: ${data.topicsStored || 0}`,
        ].join(' → ');

        const sources = data.sources?.join(', ') || 'unknown sources';

        setResult({
          success: true,
          message: `${stats}\n\nSources: ${sources}`,
        });
        // Refresh the page to show new topics
        router.refresh();
      } else {
        setResult({
          success: false,
          message: data.error || 'Failed to fetch trending topics',
        });
      }
    } catch (error) {
      const err = error as Error;
      setResult({
        success: false,
        message: err.message,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <button
        onClick={handleFetch}
        disabled={loading}
        className="px-6 py-3 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? 'Fetching Trending Topics...' : 'Fetch Trending Topics'}
      </button>

      {result && (
        <div
          className={`mt-4 p-4 rounded-lg ${
            result.success
              ? 'bg-green-50 border border-green-200 text-green-800'
              : 'bg-red-50 border border-red-200 text-red-800'
          }`}
        >
          <pre className="whitespace-pre-wrap font-mono text-sm">
            {result.message}
          </pre>
        </div>
      )}

      <p className="text-sm text-gray-500 mt-2">
        Fetches from 10 sources: Snopes, PolitiFact, FactCheck.org, Breitbart,
        Gateway Pundit, Daily Wire, InfoWars, ZeroHedge, Reddit, NewsAPI.
        <br />
        Filters by sensationalism score, analyzes political bias with AI, and
        stores contentious topics for content generation.
      </p>
    </div>
  );
}

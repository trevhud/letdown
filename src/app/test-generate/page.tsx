'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';

interface Source {
  title: string;
  url: string;
  credibility?: string;
}

interface GeneratedContent {
  message: string;
  content: {
    headline: string;
    slug: string;
    explainer_text: string;
    manipulation_tactics: string[];
    sources: Source[];
    image_url?: string;
  };
}

function TestGenerateContent() {
  const searchParams = useSearchParams();
  const [topic, setTopic] = useState('');
  const [sentiment, setSentiment] = useState<'left' | 'right' | 'neutral'>(
    'neutral'
  );
  const [result, setResult] = useState<GeneratedContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Pre-fill from URL parameters
  useEffect(() => {
    const topicParam = searchParams.get('topic');
    const sentimentParam = searchParams.get('sentiment');

    if (topicParam) {
      setTopic(topicParam);
    }

    if (
      sentimentParam &&
      ['left', 'right', 'neutral'].includes(sentimentParam)
    ) {
      setSentiment(sentimentParam as 'left' | 'right' | 'neutral');
    }
  }, [searchParams]);

  const handleGenerate = async () => {
    if (!topic.trim()) {
      setError('Please enter a topic');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const response = await fetch('/api/content/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, sentiment }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate content');
      }

      setResult(data);
    } catch (err) {
      const error = err as Error;
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50 to-blue-50 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-5xl md:text-6xl font-black mb-12 text-center bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
          Test Content Generation
        </h1>

        <div className="bg-white/80 backdrop-blur-sm p-8 md:p-10 rounded-3xl shadow-xl border border-purple-100 hover:shadow-2xl transition-shadow duration-300 mb-8">
          <div className="space-y-6">
            <div>
              <label className="block text-lg font-bold mb-3 text-gray-900">
                Topic
              </label>
              <input
                type="text"
                value={topic}
                onChange={e => setTopic(e.target.value)}
                placeholder="e.g., AI regulation, Federal Reserve rates, energy policy..."
                className="w-full p-4 border-2 border-purple-200 rounded-2xl text-lg focus:border-purple-500 focus:outline-none transition-colors duration-200"
              />
            </div>

            <div>
              <label className="block text-lg font-bold mb-3 text-gray-900">
                Sentiment
              </label>
              <select
                value={sentiment}
                onChange={e =>
                  setSentiment(e.target.value as 'left' | 'right' | 'neutral')
                }
                className="w-full p-4 border-2 border-purple-200 rounded-2xl text-lg focus:border-purple-500 focus:outline-none transition-colors duration-200"
              >
                <option value="neutral">Neutral</option>
                <option value="left">Left-leaning</option>
                <option value="right">Right-leaning</option>
              </select>
            </div>

            <button
              onClick={handleGenerate}
              disabled={loading}
              className="w-full bg-gradient-to-r from-purple-600 to-blue-600 text-white px-8 py-5 rounded-full text-xl font-black hover:from-purple-700 hover:to-blue-700 hover:scale-105 transition-all duration-300 shadow-xl hover:shadow-2xl disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
            >
              {loading
                ? 'Generating... (this may take 30-60 seconds)'
                : 'Generate Content'}
            </button>
          </div>

          {error && (
            <div className="mt-6 p-6 bg-red-50/80 backdrop-blur-sm border-2 border-red-300 rounded-2xl text-red-800 text-lg">
              {error}
            </div>
          )}
        </div>

        {result && (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-green-50 to-teal-50 border-2 border-green-300 p-6 rounded-2xl shadow-lg">
              <p className="text-green-900 font-black text-xl">
                ✓ {result.message}
              </p>
              <p className="text-lg text-green-700 mt-2">
                Go to{' '}
                <Link
                  href="/dashboard"
                  className="underline font-bold hover:text-green-900 transition-colors"
                >
                  dashboard
                </Link>{' '}
                to review and approve
              </p>
            </div>

            <div className="bg-white/80 backdrop-blur-sm p-8 rounded-3xl shadow-xl border border-purple-100 hover:shadow-2xl transition-all duration-300">
              <h2 className="text-3xl font-black mb-6 bg-gradient-to-r from-red-600 to-orange-600 bg-clip-text text-transparent">
                Generated Headline
              </h2>
              <p className="text-xl border-4 border-red-500 p-6 rounded-2xl bg-red-50/30 font-bold text-gray-900 leading-relaxed">
                {result.content.headline}
              </p>
            </div>

            <div className="bg-white/80 backdrop-blur-sm p-8 rounded-3xl shadow-xl border border-purple-100 hover:shadow-2xl transition-all duration-300">
              <h2 className="text-3xl font-black mb-6 bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
                Slug
              </h2>
              <p className="text-xl text-gray-700 font-mono">
                /{result.content.slug}
              </p>
            </div>

            <div className="bg-white/80 backdrop-blur-sm p-8 rounded-3xl shadow-xl border border-purple-100 hover:shadow-2xl transition-all duration-300">
              <h2 className="text-3xl font-black mb-6 bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                Image
              </h2>
              {result.content.image_url && (
                <div className="relative w-full aspect-video rounded-2xl shadow-lg border-2 border-purple-200 overflow-hidden hover:scale-[1.02] transition-transform duration-300">
                  <Image
                    src={result.content.image_url}
                    alt={result.content.headline}
                    fill
                    className="object-cover"
                    sizes="(max-width: 768px) 100vw, 896px"
                  />
                </div>
              )}
            </div>

            <div className="bg-white/80 backdrop-blur-sm p-8 rounded-3xl shadow-xl border border-blue-100 hover:shadow-2xl transition-all duration-300">
              <h2 className="text-3xl font-black mb-6 bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                Educational Content
              </h2>
              <p className="whitespace-pre-line text-gray-800 text-lg leading-relaxed">
                {result.content.explainer_text}
              </p>
            </div>

            <div className="bg-white/80 backdrop-blur-sm p-8 rounded-3xl shadow-xl border border-purple-100 hover:shadow-2xl transition-all duration-300">
              <h2 className="text-3xl font-black mb-6 bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                Manipulation Tactics
              </h2>
              <ul className="space-y-4">
                {result.content.manipulation_tactics?.map(
                  (tactic: string, idx: number) => (
                    <li key={idx} className="flex items-start">
                      <span className="bg-purple-500 text-white text-lg font-black rounded-xl w-10 h-10 flex items-center justify-center mr-4 flex-shrink-0 shadow-lg">
                        {idx + 1}
                      </span>
                      <span className="text-lg text-gray-800 leading-relaxed pt-1">
                        {tactic}
                      </span>
                    </li>
                  )
                )}
              </ul>
            </div>

            <div className="bg-gradient-to-br from-slate-800 via-gray-800 to-slate-900 p-8 rounded-3xl shadow-xl border border-white/10">
              <h2 className="text-3xl font-black mb-6 bg-gradient-to-r from-green-400 to-teal-400 bg-clip-text text-transparent">
                Sources (from Web Search)
              </h2>
              <ul className="space-y-3">
                {result.content.sources?.map((source, idx) => (
                  <li
                    key={idx}
                    className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/20 hover:bg-white/15 transition-all duration-300"
                  >
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white hover:text-green-300 transition-colors duration-300 text-lg font-semibold flex items-baseline justify-between gap-4"
                    >
                      <span className="flex-1">{source.title}</span>
                      <span className="text-sm text-green-400 bg-green-400/10 px-3 py-1 rounded-full font-bold">
                        {source.credibility}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TestGeneratePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50 to-blue-50 p-8 flex items-center justify-center">
          <div className="text-xl text-gray-700">Loading...</div>
        </div>
      }
    >
      <TestGenerateContent />
    </Suspense>
  );
}

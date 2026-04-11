'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function AddTopicForm() {
  const router = useRouter();
  const [topic, setTopic] = useState('');
  const [sentiment, setSentiment] = useState<'left' | 'right' | 'neutral' | ''>(
    ''
  );
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!topic.trim()) {
      setResult({
        success: false,
        message: 'Please enter a topic',
      });
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const response = await fetch('/api/trending/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          sentiment: sentiment || null,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setResult({
          success: true,
          message: `Topic added successfully! Bias detected: ${data.topic.sentiment_bias || 'unknown'}`,
        });
        // Clear form
        setTopic('');
        setSentiment('');
        // Refresh page to show new topic
        router.refresh();
      } else {
        setResult({
          success: false,
          message: data.error || 'Failed to add topic',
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
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-semibold mb-2">Topic</label>
        <input
          type="text"
          value={topic}
          onChange={e => setTopic(e.target.value)}
          placeholder="e.g., New climate policy, Supreme Court ruling, etc."
          className="w-full p-3 border rounded-lg"
        />
      </div>

      <div>
        <label className="block text-sm font-semibold mb-2">
          Political Sentiment (optional)
        </label>
        <select
          value={sentiment}
          onChange={e =>
            setSentiment(e.target.value as 'left' | 'right' | 'neutral' | '')
          }
          className="w-full p-3 border rounded-lg"
        >
          <option value="">Auto-detect with AI</option>
          <option value="neutral">Neutral</option>
          <option value="left">Left-leaning</option>
          <option value="right">Right-leaning</option>
        </select>
        <p className="text-sm text-gray-500 mt-1">
          Leave blank to let AI analyze the topic for political bias
        </p>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full px-6 py-3 bg-green-600 text-white rounded-lg font-bold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? 'Adding Topic...' : 'Add Topic'}
      </button>

      {result && (
        <div
          className={`p-4 rounded-lg ${
            result.success
              ? 'bg-green-50 border border-green-200 text-green-800'
              : 'bg-red-50 border border-red-200 text-red-800'
          }`}
        >
          {result.message}
        </div>
      )}
    </form>
  );
}

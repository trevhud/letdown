'use client';

import { useState } from 'react';

interface FacebookPage {
  page_id: string;
  page_name: string;
  category: string | null;
  sentiment_bias: string | null;
  status: string | null;
  posts_count: number | null;
  created_at: string | null;
  last_post_at: string | null;
}

interface FacebookPagesClientProps {
  pages: FacebookPage[];
}

export default function FacebookPagesClient({
  pages,
}: FacebookPagesClientProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [customizingPageId, setCustomizingPageId] = useState<string | null>(
    null
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [updatingSentimentId, setUpdatingSentimentId] = useState<string | null>(
    null
  );
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleCreatePage = async () => {
    setIsCreating(true);
    setMessage(null);

    try {
      const response = await fetch('/api/facebook/pages/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      const data = await response.json();

      if (!response.ok && response.status !== 207) {
        // 207 is partial success
        throw new Error(data.error || 'Failed to create pages');
      }

      // Handle both full success and partial success (207)
      if (data.pages && data.pages.length > 0) {
        const pagesList = data.pages
          .map(
            (p: { pageName: string; sentiment: string }) =>
              `${p.pageName} (${p.sentiment})`
          )
          .join(', ');

        if (data.partialSuccess) {
          setMessage({
            type: 'error',
            text: `⚠️ Partial success: Created ${pagesList}. ${data.error || 'Second page failed.'}`,
          });
        } else {
          setMessage({
            type: 'success',
            text: `✅ Page pair created: ${pagesList}`,
          });
        }
      } else {
        throw new Error('No pages created');
      }

      // Refresh the page after a short delay
      setTimeout(() => {
        window.location.reload();
      }, 3000);
    } catch (error) {
      const err = error as Error;
      setMessage({
        type: 'error',
        text: `❌ Error: ${err.message}`,
      });
    } finally {
      setIsCreating(false);
    }
  };

  const handleCustomizePage = async (pageId: string, pageName: string) => {
    setCustomizingPageId(pageId);
    setMessage(null);

    try {
      const response = await fetch('/api/facebook/pages/customize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page_id: pageId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to customize page');
      }

      setMessage({
        type: 'success',
        text: `✅ Page customized: "${pageName}"`,
      });

      // Refresh the page after a short delay
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (error) {
      const err = error as Error;
      setMessage({
        type: 'error',
        text: `❌ Error: ${err.message}`,
      });
    } finally {
      setCustomizingPageId(null);
    }
  };

  const handleSyncStats = async () => {
    setIsSyncing(true);
    setMessage(null);

    try {
      const response = await fetch('/api/facebook/pages/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to sync pages');
      }

      // Show errors if any occurred
      if (data.errors && data.errors.length > 0) {
        const errorMessages = (
          data.errors as Array<{ pageId: string; error: string }>
        )
          .map(e => `${e.pageId}: ${e.error}`)
          .join(', ');

        const importText =
          data.pagesImported > 0
            ? `Imported ${data.pagesImported} page(s), `
            : '';

        setMessage({
          type: 'error',
          text: `⚠️ ${importText}synced ${data.pagesSynced} page(s), but ${data.errors.length} failed: ${errorMessages}`,
        });
      } else {
        const importText =
          data.pagesImported > 0
            ? `Imported ${data.pagesImported} new page(s) and `
            : '';

        setMessage({
          type: 'success',
          text: `✅ ${importText}synced ${data.pagesSynced} page(s) from Facebook`,
        });
      }

      // Refresh the page after a short delay
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (error) {
      const err = error as Error;
      setMessage({
        type: 'error',
        text: `❌ Error: ${err.message}`,
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleUpdateSentiment = async (
    pageId: string,
    pageName: string,
    newSentiment: string | null
  ) => {
    setUpdatingSentimentId(pageId);
    setMessage(null);

    try {
      const response = await fetch('/api/facebook/pages/update-sentiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageId,
          sentimentBias: newSentiment,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update sentiment');
      }

      setMessage({
        type: 'success',
        text: `✅ Updated "${pageName}" sentiment to ${newSentiment || 'none'}`,
      });

      // Refresh the page after a short delay
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (error) {
      const err = error as Error;
      setMessage({
        type: 'error',
        text: `❌ Error: ${err.message}`,
      });
    } finally {
      setUpdatingSentimentId(null);
    }
  };

  const handleUpdateStatus = async (
    pageId: string,
    pageName: string,
    newStatus: string
  ) => {
    setUpdatingStatusId(pageId);
    setMessage(null);

    try {
      const response = await fetch('/api/facebook/pages/update-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageId,
          status: newStatus,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update status');
      }

      setMessage({
        type: 'success',
        text: `✅ Updated "${pageName}" status to ${newStatus}`,
      });

      // Refresh the page after a short delay
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (error) {
      const err = error as Error;
      setMessage({
        type: 'error',
        text: `❌ Error: ${err.message}`,
      });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  return (
    <div>
      {/* Message Banner */}
      {message && (
        <div
          className={`mb-6 p-4 rounded-lg ${
            message.type === 'success'
              ? 'bg-green-100 text-green-800 border border-green-300'
              : 'bg-red-100 text-red-800 border border-red-300'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Action Buttons */}
      <div className="mb-8 flex gap-4">
        <div>
          <button
            onClick={handleCreatePage}
            disabled={isCreating}
            className={`px-6 py-3 bg-green-600 text-white rounded-lg font-bold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed ${
              isCreating ? 'animate-pulse' : ''
            }`}
          >
            {isCreating
              ? '🤖 Creating Page Pair with AI...'
              : '➕ Create Page Pair (Left + Right)'}
          </button>
          <p className="text-sm text-gray-600 mt-2">
            Creates matching left+right page pair for sentiment-based routing
          </p>
          <p className="text-sm text-gray-600">
            ⚠️ Requires Chrome with remote debugging:{' '}
            <code className="bg-gray-100 px-2 py-1 rounded">
              chrome --remote-debugging-port=9222
            </code>
          </p>
        </div>
        <div>
          <button
            onClick={handleSyncStats}
            disabled={isSyncing}
            className={`px-6 py-3 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed ${
              isSyncing ? 'animate-pulse' : ''
            }`}
          >
            {isSyncing ? '🔄 Syncing...' : '🔄 Sync Stats from Facebook'}
          </button>
          <p className="text-sm text-gray-600 mt-2">
            Updates post counts from Facebook
          </p>
        </div>
      </div>

      {/* Existing Pages Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {pages.map(page => (
          <div
            key={page.page_id}
            className="group bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-gray-200 hover:border-purple-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1 overflow-hidden"
          >
            {/* Header with sentiment badge */}
            <div
              className={`h-2 ${
                page.sentiment_bias === 'left'
                  ? 'bg-gradient-to-r from-blue-500 to-blue-600'
                  : page.sentiment_bias === 'right'
                    ? 'bg-gradient-to-r from-red-500 to-red-600'
                    : 'bg-gradient-to-r from-gray-400 to-gray-500'
              }`}
            />

            <div className="p-6">
              {/* Page Name */}
              <h3 className="text-xl font-bold text-gray-900 mb-2 line-clamp-2">
                {page.page_name}
              </h3>

              {/* Stats Grid */}
              <div className="mb-4">
                <div className="bg-purple-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 font-semibold uppercase tracking-wide mb-1">
                    Posts
                  </p>
                  <p className="text-2xl font-black text-purple-600">
                    {page.posts_count || 0}
                  </p>
                </div>
              </div>

              {/* Status Selector */}
              <div className="mb-4">
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">
                  Status
                </label>
                <select
                  value={page.status || 'active'}
                  onChange={e =>
                    handleUpdateStatus(
                      page.page_id,
                      page.page_name,
                      e.target.value
                    )
                  }
                  disabled={updatingStatusId === page.page_id}
                  className={`w-full px-4 py-2 rounded-lg border-2 font-semibold transition-all ${
                    page.status === 'active'
                      ? 'border-green-300 bg-green-50 text-green-700'
                      : page.status === 'disabled'
                        ? 'border-gray-300 bg-gray-50 text-gray-700'
                        : page.status === 'banned'
                          ? 'border-red-300 bg-red-50 text-red-700'
                          : page.status === 'rate_limited'
                            ? 'border-yellow-300 bg-yellow-50 text-yellow-700'
                            : 'border-gray-300 bg-gray-50 text-gray-700'
                  } ${
                    updatingStatusId === page.page_id
                      ? 'opacity-50 cursor-not-allowed'
                      : 'hover:shadow-md cursor-pointer'
                  }`}
                >
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                  <option value="banned">Banned</option>
                  <option value="rate_limited">Rate Limited</option>
                </select>
              </div>

              {/* Sentiment Selector */}
              <div className="mb-4">
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">
                  Sentiment Bias
                </label>
                <select
                  value={page.sentiment_bias || ''}
                  onChange={e =>
                    handleUpdateSentiment(
                      page.page_id,
                      page.page_name,
                      e.target.value || null
                    )
                  }
                  disabled={updatingSentimentId === page.page_id}
                  className={`w-full px-4 py-2 rounded-lg border-2 font-semibold transition-all ${
                    page.sentiment_bias === 'left'
                      ? 'border-blue-300 bg-blue-50 text-blue-700'
                      : page.sentiment_bias === 'right'
                        ? 'border-red-300 bg-red-50 text-red-700'
                        : 'border-gray-300 bg-gray-50 text-gray-700'
                  } ${
                    updatingSentimentId === page.page_id
                      ? 'opacity-50 cursor-not-allowed'
                      : 'hover:shadow-md cursor-pointer'
                  }`}
                >
                  <option value="">None</option>
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                  <option value="neutral">Neutral</option>
                </select>
              </div>

              {/* Metadata */}
              <div className="mb-4 space-y-1">
                <p className="text-xs text-gray-500">
                  <span className="font-semibold">Category:</span>{' '}
                  {page.category || 'N/A'}
                </p>
                <p className="text-xs text-gray-500 font-mono truncate">
                  <span className="font-semibold">ID:</span> {page.page_id}
                </p>
                {page.last_post_at && (
                  <p className="text-xs text-gray-500">
                    <span className="font-semibold">Last Post:</span>{' '}
                    {new Date(page.last_post_at).toLocaleDateString()}
                  </p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2">
                <button
                  onClick={() =>
                    handleCustomizePage(page.page_id, page.page_name)
                  }
                  disabled={customizingPageId !== null}
                  className={`flex-1 px-4 py-2 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-lg font-bold hover:from-purple-700 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all ${
                    customizingPageId === page.page_id ? 'animate-pulse' : ''
                  }`}
                >
                  {customizingPageId === page.page_id ? '🤖 ...' : '🎨'}
                </button>
                <a
                  href={`https://facebook.com/${page.page_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 px-4 py-2 bg-gray-700 text-white rounded-lg font-bold hover:bg-gray-800 transition-all text-center"
                >
                  View
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

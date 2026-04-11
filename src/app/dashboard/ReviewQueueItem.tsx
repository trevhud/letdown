'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

interface ReviewQueueItemProps {
  content: {
    id: string;
    headline: string;
    slug: string | null;
    sentiment: string | null;
    source_url: string | null;
    image_url: string | null;
    explainer_text: string | null;
    manipulation_tactics: string[] | null;
    trending_topics?: {
      topic: string;
    } | null;
  };
}

export function ReviewQueueItem({ content }: ReviewQueueItemProps) {
  const router = useRouter();
  const [regenerating, setRegenerating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const handleRegenerateImage = async (e: React.MouseEvent) => {
    e.preventDefault();
    setRegenerating(true);

    try {
      const response = await fetch('/api/content/regenerate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentId: content.id }),
      });

      if (response.ok) {
        router.refresh();
      }
    } catch (error) {
      console.error('Failed to regenerate image:', error);
    } finally {
      setRegenerating(false);
    }
  };

  const handleApprove = async (e: React.MouseEvent) => {
    e.preventDefault();
    setApproving(true);

    try {
      const response = await fetch('/api/content/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentId: content.id }),
      });

      if (response.ok) {
        router.refresh();
      }
    } catch (error) {
      console.error('Failed to approve content:', error);
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async (e: React.MouseEvent) => {
    e.preventDefault();
    setRejecting(true);

    try {
      const response = await fetch('/api/content/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentId: content.id }),
      });

      if (response.ok) {
        router.refresh();
      }
    } catch (error) {
      console.error('Failed to reject content:', error);
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div className="bg-white/60 backdrop-blur-sm border border-gray-200 rounded-2xl p-6 hover:border-purple-300 hover:shadow-lg transition-all duration-300">
      <div className="flex gap-6">
        {/* Image - smaller, fixed size on left */}
        {content.image_url && (
          <div className="relative w-48 h-32 flex-shrink-0 rounded-lg shadow-md overflow-hidden">
            <Image
              src={content.image_url}
              alt={content.headline}
              fill
              className="object-cover"
              sizes="192px"
            />
          </div>
        )}

        {/* Content - main area */}
        <div className="flex-1 min-w-0">
          <h3 className="text-xl font-black mb-2 text-gray-900 line-clamp-2">
            {content.headline}
          </h3>

          <div className="flex items-center gap-4 mb-3 text-sm text-gray-600">
            <span>
              <span className="font-bold text-gray-900">Topic:</span>{' '}
              {content.trending_topics?.topic}
            </span>
            <span>•</span>
            <span>
              <span className="font-bold text-gray-900">Sentiment:</span>{' '}
              {content.sentiment}
            </span>
            {!content.image_url && (
              <>
                <span>•</span>
                <span className="text-orange-600 font-bold">
                  ⚠️ Missing Image
                </span>
              </>
            )}
          </div>

          {content.source_url && (
            <div className="mb-3">
              <a
                href={content.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-blue-600 hover:text-blue-800 underline flex items-center gap-1"
              >
                <span>📰 View Original Story</span>
                <span>→</span>
              </a>
            </div>
          )}

          <p className="text-sm text-gray-700 mb-3 line-clamp-2">
            {content.explainer_text}
          </p>

          {content.manipulation_tactics && (
            <p className="text-xs text-gray-600 mb-3">
              <strong className="font-bold text-gray-900">Tactics:</strong>{' '}
              {content.manipulation_tactics.slice(0, 2).join(', ')}
              {content.manipulation_tactics.length > 2 &&
                ` +${content.manipulation_tactics.length - 2} more`}
            </p>
          )}
        </div>

        {/* Actions - buttons on right */}
        <div className="flex flex-col gap-2 flex-shrink-0">
          {!content.image_url && (
            <button
              onClick={handleRegenerateImage}
              disabled={regenerating}
              className="bg-gradient-to-r from-purple-600 to-pink-600 text-white px-4 py-2 rounded-lg font-bold text-sm hover:from-purple-700 hover:to-pink-700 hover:scale-105 transition-all duration-300 shadow-md whitespace-nowrap disabled:opacity-50 disabled:hover:scale-100"
            >
              {regenerating ? '🔄' : '🎨 Image'}
            </button>
          )}
          <button
            onClick={handleApprove}
            disabled={approving}
            className="bg-gradient-to-r from-green-600 to-green-700 text-white px-4 py-2 rounded-lg font-bold text-sm hover:from-green-700 hover:to-green-800 hover:scale-105 transition-all duration-300 shadow-md whitespace-nowrap disabled:opacity-50 disabled:hover:scale-100"
          >
            {approving ? '⏳' : '✓ Approve'}
          </button>
          <button
            onClick={handleReject}
            disabled={rejecting}
            className="bg-gradient-to-r from-red-600 to-red-700 text-white px-4 py-2 rounded-lg font-bold text-sm hover:from-red-700 hover:to-red-800 hover:scale-105 transition-all duration-300 shadow-md whitespace-nowrap disabled:opacity-50 disabled:hover:scale-100"
          >
            {rejecting ? '⏳' : '✗ Reject'}
          </button>
          <Link
            href={`/${content.slug}`}
            className="bg-gradient-to-r from-blue-600 to-blue-700 text-white px-4 py-2 rounded-lg font-bold text-sm hover:from-blue-700 hover:to-blue-800 hover:scale-105 transition-all duration-300 shadow-md whitespace-nowrap text-center"
          >
            Review
          </Link>
        </div>
      </div>
    </div>
  );
}

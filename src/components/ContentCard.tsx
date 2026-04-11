'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

export interface ContentCardData {
  id: string;
  headline: string;
  slug: string | null;
  sentiment: string | null;
  image_url: string | null;
  explainer_text: string | null;
  manipulation_tactics: string[] | null;
  status: string | null;
  created_at?: string | null;
  trending_topics?: {
    topic: string;
  } | null;
}

interface ContentCardProps {
  content: ContentCardData;
  variant?: 'review' | 'approved' | 'published';
  onApprove?: (contentId: string) => Promise<void>;
  onReject?: (contentId: string) => Promise<void>;
  onPost?: (contentId: string) => Promise<void>;
  onDelete?: (contentId: string) => Promise<void>;
}

export function ContentCard({
  content,
  variant = 'review',
  onApprove,
  onReject,
  onPost,
  onDelete,
}: ContentCardProps) {
  const router = useRouter();
  const [regenerating, setRegenerating] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);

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
    setLoading('approve');

    try {
      if (onApprove) {
        await onApprove(content.id);
      } else {
        const response = await fetch('/api/content/approve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contentId: content.id }),
        });

        if (response.ok) {
          router.refresh();
        }
      }
    } catch (error) {
      console.error('Failed to approve content:', error);
    } finally {
      setLoading(null);
    }
  };

  const handleReject = async (e: React.MouseEvent) => {
    e.preventDefault();
    setLoading('reject');

    try {
      if (onReject) {
        await onReject(content.id);
      } else {
        const response = await fetch('/api/content/reject', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contentId: content.id }),
        });

        if (response.ok) {
          router.refresh();
        }
      }
    } catch (error) {
      console.error('Failed to reject content:', error);
    } finally {
      setLoading(null);
    }
  };

  const handlePost = async (e: React.MouseEvent) => {
    e.preventDefault();
    setLoading('post');

    try {
      if (onPost) {
        await onPost(content.id);
      } else {
        // Default posting logic
        const response = await fetch('/api/social/post', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contentId: content.id }),
        });

        if (response.ok) {
          router.refresh();
        }
      }
    } catch (error) {
      console.error('Failed to post content:', error);
    } finally {
      setLoading(null);
    }
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.preventDefault();

    if (
      !confirm(
        'Are you sure you want to delete this content? This cannot be undone.'
      )
    ) {
      return;
    }

    setLoading('delete');

    try {
      if (onDelete) {
        await onDelete(content.id);
      } else {
        const response = await fetch('/api/content/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contentId: content.id }),
        });

        if (response.ok) {
          router.refresh();
        } else {
          const data = await response.json();
          throw new Error(data.error || 'Failed to delete content');
        }
      }
    } catch (error) {
      console.error('Failed to delete content:', error);
      alert('Failed to delete content. Please try again.');
    } finally {
      setLoading(null);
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

          <div className="flex items-center gap-4 mb-3 text-sm text-gray-600 flex-wrap">
            {content.trending_topics?.topic && (
              <>
                <span>
                  <span className="font-bold text-gray-900">Topic:</span>{' '}
                  {content.trending_topics.topic}
                </span>
                <span>•</span>
              </>
            )}
            {content.sentiment && (
              <>
                <span>
                  <span className="font-bold text-gray-900">Sentiment:</span>{' '}
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                      content.sentiment === 'left'
                        ? 'bg-blue-100 text-blue-700'
                        : content.sentiment === 'right'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-gray-100 text-gray-700'
                    }`}
                  >
                    {content.sentiment}
                  </span>
                </span>
              </>
            )}
            {content.created_at && (
              <>
                <span>•</span>
                <span>
                  {new Date(content.created_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              </>
            )}
            {!content.image_url && (
              <>
                <span>•</span>
                <span className="text-orange-600 font-bold">
                  ⚠️ Missing Image
                </span>
              </>
            )}
          </div>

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
          {/* Image regeneration - only show in review variant */}
          {variant === 'review' && !content.image_url && (
            <button
              onClick={handleRegenerateImage}
              disabled={regenerating}
              className="bg-gradient-to-r from-purple-600 to-pink-600 text-white px-4 py-2 rounded-lg font-bold text-sm hover:from-purple-700 hover:to-pink-700 hover:scale-105 transition-all duration-300 shadow-md whitespace-nowrap disabled:opacity-50 disabled:hover:scale-100"
            >
              {regenerating ? '🔄' : '🎨 Image'}
            </button>
          )}

          {/* Review actions */}
          {variant === 'review' && (
            <>
              <button
                onClick={handleApprove}
                disabled={loading === 'approve'}
                className="bg-gradient-to-r from-green-600 to-green-700 text-white px-4 py-2 rounded-lg font-bold text-sm hover:from-green-700 hover:to-green-800 hover:scale-105 transition-all duration-300 shadow-md whitespace-nowrap disabled:opacity-50 disabled:hover:scale-100"
              >
                {loading === 'approve' ? '⏳' : '✓ Approve'}
              </button>
              <button
                onClick={handleReject}
                disabled={loading === 'reject'}
                className="bg-gradient-to-r from-red-600 to-red-700 text-white px-4 py-2 rounded-lg font-bold text-sm hover:from-red-700 hover:to-red-800 hover:scale-105 transition-all duration-300 shadow-md whitespace-nowrap disabled:opacity-50 disabled:hover:scale-100"
              >
                {loading === 'reject' ? '⏳' : '✗ Reject'}
              </button>
            </>
          )}

          {/* Approved actions */}
          {variant === 'approved' && (
            <button
              onClick={handlePost}
              disabled={loading === 'post'}
              className="bg-gradient-to-r from-blue-600 to-blue-700 text-white px-4 py-2 rounded-lg font-bold text-sm hover:from-blue-700 hover:to-blue-800 hover:scale-105 transition-all duration-300 shadow-md whitespace-nowrap disabled:opacity-50 disabled:hover:scale-100"
            >
              {loading === 'post' ? '⏳' : '📤 Post Now'}
            </button>
          )}

          {/* View link - always show */}
          <Link
            href={`/${content.slug}`}
            className="bg-gradient-to-r from-blue-600 to-blue-700 text-white px-4 py-2 rounded-lg font-bold text-sm hover:from-blue-700 hover:to-blue-800 hover:scale-105 transition-all duration-300 shadow-md whitespace-nowrap text-center"
          >
            {variant === 'published' ? '👁 View' : '📄 Review'}
          </Link>

          {/* Delete button - always show */}
          <button
            onClick={handleDelete}
            disabled={loading === 'delete'}
            className="bg-gradient-to-r from-gray-600 to-gray-700 text-white px-4 py-2 rounded-lg font-bold text-sm hover:from-gray-700 hover:to-gray-800 hover:scale-105 transition-all duration-300 shadow-md whitespace-nowrap disabled:opacity-50 disabled:hover:scale-100"
          >
            {loading === 'delete' ? '⏳' : '🗑 Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

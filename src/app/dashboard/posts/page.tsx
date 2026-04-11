'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';

interface Post {
  id: string;
  platform: string;
  account_name: string;
  post_url: string | null;
  platform_post_id: string | null;
  status: string;
  posted_at: string | null;
  created_at: string;
  generated_content: {
    headline: string;
    slug: string;
    image_url: string | null;
  } | null;
}

export default function PostsPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    fetchPosts();
  }, []);

  const fetchPosts = async () => {
    try {
      const response = await fetch('/api/posts/list');
      if (response.ok) {
        const data = await response.json();
        setPosts(data);
      }
    } catch (error) {
      console.error('Failed to fetch posts:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (postId: string) => {
    if (
      !confirm(
        'Are you sure you want to delete this post? This will remove it from Facebook and our database.'
      )
    ) {
      return;
    }

    setDeleting(postId);
    try {
      const response = await fetch('/api/social/post', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId }),
      });

      if (response.ok) {
        // Remove from UI
        setPosts(prev => prev.filter(p => p.id !== postId));
      } else {
        const error = await response.json();
        alert(`Failed to delete: ${error.error}`);
      }
    } catch (error) {
      console.error('Delete error:', error);
      alert('Failed to delete post');
    } finally {
      setDeleting(null);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/3 mb-8"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-4xl font-black mb-2 bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
            Posts
          </h2>
          <p className="text-gray-600">
            Manage posts published to social media
          </p>
        </div>
        <Link
          href="/dashboard"
          className="px-6 py-3 bg-gradient-to-r from-gray-600 to-gray-700 text-white rounded-xl font-bold hover:from-gray-700 hover:to-gray-800 transition-all duration-300 shadow-lg"
        >
          Back to Dashboard
        </Link>
      </div>

      {/* Posts Table */}
      {posts.length === 0 ? (
        <div className="bg-white/80 backdrop-blur-sm p-12 rounded-3xl shadow-xl border border-purple-100 text-center">
          <p className="text-xl text-gray-600">No posts yet</p>
          <Link
            href="/dashboard"
            className="inline-block mt-6 text-purple-600 font-bold hover:text-purple-700"
          >
            Go to Dashboard
          </Link>
        </div>
      ) : (
        <div className="bg-white/80 backdrop-blur-sm rounded-3xl shadow-xl border border-purple-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gradient-to-r from-purple-50 to-blue-50">
                <tr>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">
                    Image
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">
                    Headline
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">
                    Platform
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">
                    Account
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">
                    Status
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">
                    Posted
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-100">
                {posts.map(post => (
                  <tr
                    key={post.id}
                    className="hover:bg-purple-50/50 transition-colors"
                  >
                    {/* Image */}
                    <td className="px-6 py-4">
                      {post.generated_content?.image_url ? (
                        <div className="relative w-16 h-16 rounded-lg overflow-hidden">
                          <Image
                            src={post.generated_content.image_url}
                            alt={post.generated_content.headline}
                            fill
                            className="object-cover"
                            sizes="64px"
                          />
                        </div>
                      ) : (
                        <div className="w-16 h-16 bg-gray-200 rounded-lg flex items-center justify-center text-gray-400 text-xs">
                          No image
                        </div>
                      )}
                    </td>

                    {/* Headline */}
                    <td className="px-6 py-4">
                      <div className="max-w-md">
                        <p className="font-bold text-gray-900 line-clamp-2">
                          {post.generated_content?.headline || 'Unknown'}
                        </p>
                        {post.generated_content?.slug && (
                          <p className="text-xs text-gray-500 font-mono mt-1">
                            /{post.generated_content.slug}
                          </p>
                        )}
                      </div>
                    </td>

                    {/* Platform */}
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 capitalize">
                        {post.platform}
                      </span>
                    </td>

                    {/* Account */}
                    <td className="px-6 py-4">
                      <p className="text-sm text-gray-700">
                        {post.account_name}
                      </p>
                    </td>

                    {/* Status */}
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          post.status === 'posted'
                            ? 'bg-green-100 text-green-800'
                            : post.status === 'failed'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-gray-100 text-gray-800'
                        }`}
                      >
                        {post.status}
                      </span>
                    </td>

                    {/* Posted */}
                    <td className="px-6 py-4">
                      <p className="text-sm text-gray-600">
                        {post.posted_at
                          ? new Date(post.posted_at).toLocaleDateString(
                              'en-US',
                              {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                              }
                            )
                          : '-'}
                      </p>
                    </td>

                    {/* Actions */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {post.post_url && (
                          <a
                            href={post.post_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:text-blue-800 text-sm font-bold"
                          >
                            View
                          </a>
                        )}
                        <button
                          onClick={() => handleDelete(post.id)}
                          disabled={deleting === post.id}
                          className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                        >
                          {deleting === post.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

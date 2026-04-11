'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ContentCard, ContentCardData } from '@/components/ContentCard';
import type { User } from '@supabase/supabase-js';

interface ReviewPageClientProps {
  initialContent: ContentCardData[];
  initialTab: string;
  user: User;
}

export function ReviewPageClient({
  initialContent,
  initialTab,
  user,
}: ReviewPageClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState(initialTab);

  const tabs = [
    { id: 'pending', label: 'Pending Review', icon: '⚠️' },
    { id: 'approved', label: 'Approved (Not Posted)', icon: '✓' },
    { id: 'published', label: 'Published', icon: '🚀' },
  ];

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    router.push(`/dashboard/review?tab=${tabId}`);
  };

  const getVariant = (
    tab: string
  ): 'review' | 'approved' | 'published' | undefined => {
    if (tab === 'pending') return 'review';
    if (tab === 'approved') return 'approved';
    if (tab === 'published') return 'published';
    return undefined;
  };

  return (
    <div className="max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="mb-8 flex justify-between items-start">
        <div>
          <h2 className="text-4xl font-black mb-2 bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
            Content Review
          </h2>
          <p className="text-gray-600 text-lg">
            Manage and review generated content
          </p>
        </div>
        <Link
          href="/dashboard"
          className="px-6 py-3 bg-white text-gray-700 border border-gray-300 rounded-xl font-bold hover:bg-gray-50 hover:scale-105 transition-all duration-300 shadow-md"
        >
          ← Dashboard
        </Link>
      </div>

      {/* Tabs */}
      <div className="mb-8 bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-purple-100 p-2">
        <div className="flex gap-2">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`flex-1 px-6 py-4 rounded-xl font-bold text-sm transition-all duration-300 ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-lg scale-105'
                  : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              <span className="mr-2">{tab.icon}</span>
              {tab.label}
              {tab.id === activeTab && (
                <span className="ml-2 px-2 py-1 bg-white/20 rounded-full text-xs">
                  {initialContent.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content Grid */}
      {!initialContent || initialContent.length === 0 ? (
        <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg p-12 text-center border border-purple-100">
          <p className="text-gray-500 text-lg">
            {activeTab === 'pending' && 'No content waiting for review'}
            {activeTab === 'approved' &&
              'No approved content waiting to be posted'}
            {activeTab === 'published' && 'No published content yet'}
          </p>
          {activeTab === 'pending' && (
            <Link
              href="/test-generate"
              className="inline-block mt-6 px-8 py-4 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-xl font-bold hover:from-purple-700 hover:to-blue-700 hover:scale-105 transition-all duration-300 shadow-lg"
            >
              Generate Content
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {initialContent.map(content => (
            <ContentCard
              key={content.id}
              content={content}
              variant={getVariant(activeTab)}
            />
          ))}
        </div>
      )}

      {/* Info Box for Approved Tab */}
      {activeTab === 'approved' && initialContent.length > 0 && (
        <div className="mt-8 bg-blue-50 border border-blue-200 rounded-xl p-6">
          <h3 className="text-lg font-bold text-blue-900 mb-2">
            📅 Automated Posting Schedule
          </h3>
          <p className="text-blue-700">
            Approved content will be automatically posted according to your
            automation schedule. You can also manually post content using the
            &quot;Post Now&quot; button, or adjust the schedule in the{' '}
            <Link
              href="/dashboard"
              className="font-bold underline hover:text-blue-900"
            >
              dashboard settings
            </Link>
            .
          </p>
        </div>
      )}
    </div>
  );
}

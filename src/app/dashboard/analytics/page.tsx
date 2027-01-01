import { getSessionUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { container } from '@/lib/di-container';
import {
  IAnalyticsService,
  OverviewStats,
} from '@/services/interfaces/IAnalyticsService';
import { SyncMetricsButton } from '@/components/SyncMetricsButton';

export const dynamic = 'force-dynamic';

async function getAnalytics(): Promise<OverviewStats | null> {
  const user = await getSessionUser();

  if (!user) {
    redirect('/login');
  }

  try {
    // Resolve analytics service from DI container
    const analyticsService =
      container.resolve<IAnalyticsService>('AnalyticsService');

    // Get overview stats directly
    const stats = await analyticsService.getOverviewStats(30);
    return stats;
  } catch (error) {
    console.error('Error fetching analytics:', error);
    return null;
  }
}

export default async function AnalyticsPage() {
  const stats = await getAnalytics();

  if (!stats) {
    return (
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-6">Analytics</h1>
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
          <p className="text-yellow-800">
            Unable to load analytics. Please try again later.
          </p>
        </div>
      </div>
    );
  }

  const formatTime = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds}s`;
  };

  const VARIANT_META: Record<
    string,
    { label: string; badgeClass: string }
  > = {
    provocative: {
      label: 'Provocative',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    },
    absurd_plausible: {
      label: 'Absurd-Plausible',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    },
    curiosity_gap: {
      label: 'Curiosity Gap',
      badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    },
    breaking_alert: {
      label: 'Breaking Alert',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    },
  };

  const CANONICAL_VARIANTS = [
    'provocative',
    'absurd_plausible',
    'curiosity_gap',
    'breaking_alert',
  ];

  const formatVariantLabel = (variant: string) =>
    VARIANT_META[variant]?.label ||
    variant
      .split('_')
      .map(w => (w ? w[0].toUpperCase() + w.slice(1) : ''))
      .join(' ');

  const variantByKey = new Map(
    stats.variantPerformance.map(v => [v.variant, v])
  );
  const headlineVariantRows = [
    ...CANONICAL_VARIANTS.map(
      key =>
        variantByKey.get(key) || {
          variant: key,
          posts: 0,
          impressions: 0,
          fbClicks: 0,
          siteClicks: 0,
          ctr: 0,
          reactions: 0,
          comments: 0,
          shares: 0,
          engagement: 0,
          avgTimeOnPage: 0,
          avgScrollDepth: 0,
        }
    ),
    ...stats.variantPerformance.filter(
      v => !CANONICAL_VARIANTS.includes(v.variant)
    ),
  ];

  const PLATFORM_META: Record<
    string,
    { label: string; dotClass: string; badgeClass: string }
  > = {
    facebook: {
      label: 'Facebook',
      dotClass: 'bg-blue-600',
      badgeClass: 'bg-blue-100 text-blue-800',
    },
    bluesky: {
      label: 'Bluesky',
      dotClass: 'bg-sky-500',
      badgeClass: 'bg-sky-100 text-sky-800',
    },
    threads: {
      label: 'Threads',
      dotClass: 'bg-slate-900',
      badgeClass: 'bg-slate-100 text-slate-800',
    },
    x: {
      label: 'X',
      dotClass: 'bg-zinc-900',
      badgeClass: 'bg-zinc-100 text-zinc-800',
    },
    instagram: {
      label: 'Instagram',
      dotClass: 'bg-pink-500',
      badgeClass: 'bg-pink-100 text-pink-800',
    },
    linkedin: {
      label: 'LinkedIn',
      dotClass: 'bg-indigo-700',
      badgeClass: 'bg-indigo-100 text-indigo-800',
    },
  };

  const formatPlatformLabel = (platform: string) =>
    PLATFORM_META[platform.toLowerCase()]?.label ||
    platform.charAt(0).toUpperCase() + platform.slice(1);

  const cohortByKey = new Map(
    (stats.cohortPerformance || []).map(c => [c.cohort, c])
  );
  const emptyCohort = (cohort: string) => ({
    cohort,
    pagesCount: 0,
    posts: 0,
    impressions: 0,
    fbClicks: 0,
    siteClicks: 0,
    ctr: 0,
    reactions: 0,
    comments: 0,
    shares: 0,
    engagement: 0,
  });
  const linkOnlyCohort = cohortByKey.get('link_only') || emptyCohort('link_only');
  const warmupCohort = cohortByKey.get('warmup') || emptyCohort('warmup');
  const extraCohorts = (stats.cohortPerformance || []).filter(
    c => c.cohort !== 'link_only' && c.cohort !== 'warmup'
  );
  const cohortCtrDelta =
    linkOnlyCohort.impressions > 0 && warmupCohort.impressions > 0
      ? warmupCohort.ctr - linkOnlyCohort.ctr
      : null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/dashboard"
            className="group inline-flex items-center gap-2 text-indigo-600 hover:text-indigo-700 font-medium transition-colors mb-6"
          >
            <svg
              className="w-5 h-5 transform group-hover:-translate-x-1 transition-transform"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Back to Dashboard
          </Link>
          <div className="flex items-center gap-4 mb-3">
            <div className="p-3 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl shadow-lg">
              <svg
                className="w-8 h-8 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                />
              </svg>
            </div>
            <div className="flex-1">
              <h1 className="text-5xl font-black bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
                Analytics
              </h1>
              <p className="text-gray-600 text-lg mt-1">
                Track impressions, clicks, CTR, and A/B headline performance
              </p>
            </div>
            <SyncMetricsButton
              lastSyncedAt={stats.impressionsSummary.lastSyncedAt}
            />
          </div>
        </div>

        {/* Facebook Impressions & CTR Summary */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-indigo-100 p-6">
            <h3 className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-2">
              FB Impressions (Views)
            </h3>
            <p className="text-4xl font-black text-indigo-700">
              {stats.impressionsSummary.totalImpressions.toLocaleString()}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Across {stats.impressionsSummary.totalPosts} published posts
            </p>
          </div>
          <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-emerald-100 p-6">
            <h3 className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-2">
              Overall CTR
            </h3>
            <p className="text-4xl font-black text-emerald-600">
              {stats.impressionsSummary.ctr.toFixed(2)}%
            </p>
            <p className="text-xs text-gray-500 mt-1">
              FB clicks: {stats.impressionsSummary.totalFbClicks.toLocaleString()}
            </p>
          </div>
          <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-pink-100 p-6">
            <h3 className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-2">
              FB Reactions &amp; Shares
            </h3>
            <p className="text-4xl font-black text-pink-600">
              {(
                stats.impressionsSummary.totalReactions +
                stats.impressionsSummary.totalShares
              ).toLocaleString()}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {stats.impressionsSummary.totalReactions} reactions ·{' '}
              {stats.impressionsSummary.totalShares} shares ·{' '}
              {stats.impressionsSummary.totalComments} comments
            </p>
          </div>
          <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-purple-100 p-6">
            <h3 className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-2">
              Headline Strategies
            </h3>
            <p className="text-4xl font-black text-purple-700">
              {stats.variantPerformance.length}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              4 variants · Provocative, Absurd-Plausible, Curiosity Gap, Breaking Alert
            </p>
          </div>
        </div>

        {/* Overview Cards - Glassmorphism with Gradients */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {/* Total Clicks Card */}
          <div className="group relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-blue-100 hover:border-blue-300 hover:shadow-2xl transition-all duration-300 hover:-translate-y-2">
            <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-blue-500/10 to-indigo-500/10 rounded-full -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-500"></div>
            <div className="relative p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                  Total Clicks
                </h3>
                <div className="p-2 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl">
                  <svg
                    className="w-4 h-4 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122"
                    />
                  </svg>
                </div>
              </div>
              <p className="text-5xl font-black bg-gradient-to-br from-blue-600 to-indigo-600 bg-clip-text text-transparent mb-2 group-hover:scale-105 transition-transform">
                {stats.totalClicks.toLocaleString()}
              </p>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                  <svg
                    className="w-3 h-3 mr-1"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M12 7a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0V8.414l-4.293 4.293a1 1 0 01-1.414 0L8 10.414l-4.293 4.293a1 1 0 01-1.414-1.414l5-5a1 1 0 011.414 0L11 10.586 14.586 7H12z"
                      clipRule="evenodd"
                    />
                  </svg>
                  {stats.totalClicksLast7Days}
                </span>
                <span className="text-sm text-gray-600">last 7 days</span>
              </div>
            </div>
          </div>

          {/* Last 30 Days Card */}
          <div className="group relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-purple-100 hover:border-purple-300 hover:shadow-2xl transition-all duration-300 hover:-translate-y-2">
            <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-purple-500/10 to-pink-500/10 rounded-full -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-500"></div>
            <div className="relative p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                  Last 30 Days
                </h3>
                <div className="p-2 bg-gradient-to-br from-purple-500 to-pink-600 rounded-xl">
                  <svg
                    className="w-4 h-4 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                </div>
              </div>
              <p className="text-5xl font-black bg-gradient-to-br from-purple-600 to-pink-600 bg-clip-text text-transparent mb-2 group-hover:scale-105 transition-transform">
                {stats.totalClicksLast30Days.toLocaleString()}
              </p>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-500"
                    style={{
                      width: `${stats.totalClicks > 0 ? (stats.totalClicksLast30Days / stats.totalClicks) * 100 : 0}%`,
                    }}
                  ></div>
                </div>
                <span className="text-sm font-semibold text-gray-700">
                  {stats.totalClicksLast30Days > 0 && stats.totalClicks > 0
                    ? `${Math.round((stats.totalClicksLast30Days / stats.totalClicks) * 100)}%`
                    : '0%'}
                </span>
              </div>
            </div>
          </div>

          {/* Avg Time Card */}
          <div className="group relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-emerald-100 hover:border-emerald-300 hover:shadow-2xl transition-all duration-300 hover:-translate-y-2">
            <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-emerald-500/10 to-teal-500/10 rounded-full -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-500"></div>
            <div className="relative p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                  Avg Time
                </h3>
                <div className="p-2 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl">
                  <svg
                    className="w-4 h-4 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
              </div>
              <p className="text-5xl font-black bg-gradient-to-br from-emerald-600 to-teal-600 bg-clip-text text-transparent mb-2 group-hover:scale-105 transition-transform">
                {formatTime(stats.avgTimeOnPage)}
              </p>
              <p className="text-sm text-gray-600 flex items-center gap-1">
                <svg
                  className="w-4 h-4"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
                    clipRule="evenodd"
                  />
                </svg>
                on page (30d avg)
              </p>
            </div>
          </div>

          {/* Avg Scroll Card */}
          <div className="group relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-orange-100 hover:border-orange-300 hover:shadow-2xl transition-all duration-300 hover:-translate-y-2">
            <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-orange-500/10 to-amber-500/10 rounded-full -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-500"></div>
            <div className="relative p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                  Scroll Depth
                </h3>
                <div className="p-2 bg-gradient-to-br from-orange-500 to-amber-600 rounded-xl">
                  <svg
                    className="w-4 h-4 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 14l-7 7m0 0l-7-7m7 7V3"
                    />
                  </svg>
                </div>
              </div>
              <p className="text-5xl font-black bg-gradient-to-br from-orange-600 to-amber-600 bg-clip-text text-transparent mb-2 group-hover:scale-105 transition-transform">
                {stats.avgScrollDepth}%
              </p>
              <div className="relative pt-1">
                <div className="flex mb-2 items-center justify-between">
                  <div className="text-xs font-semibold inline-block text-gray-600">
                    Engagement
                  </div>
                </div>
                <div className="overflow-hidden h-2 text-xs flex rounded-full bg-gray-200">
                  <div
                    style={{ width: `${stats.avgScrollDepth}%` }}
                    className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-gradient-to-r from-orange-500 to-amber-500 transition-all duration-500"
                  ></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Channel Performance */}
        <div className="bg-white/80 backdrop-blur-sm rounded-3xl shadow-xl border border-gray-200 p-8 mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-3xl font-black bg-gradient-to-r from-cyan-600 to-blue-600 bg-clip-text text-transparent">
                Channel Performance
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                Compare distribution across Facebook, Bluesky, Threads, and other channels
              </p>
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-cyan-50 text-cyan-800 border border-cyan-200">
              {stats.platformPerformance.length} active{' '}
              {stats.platformPerformance.length === 1 ? 'channel' : 'channels'}
            </span>
          </div>
          {stats.platformPerformance.length === 0 ? (
            <p className="text-gray-500">No published channel data yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-xs font-bold uppercase text-gray-500">
                    <th className="py-3 pr-4">Channel</th>
                    <th className="py-3 px-4">Posts</th>
                    <th className="py-3 px-4">Impressions</th>
                    <th className="py-3 px-4">Human Clicks</th>
                    <th className="py-3 px-4">CTR</th>
                    <th className="py-3 pl-4">Engagement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {stats.platformPerformance.map(ch => {
                    const meta = PLATFORM_META[ch.platform.toLowerCase()];
                    return (
                      <tr key={ch.platform} className="hover:bg-cyan-50/40">
                        <td className="py-3 pr-4 font-bold text-gray-900">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-2.5 h-2.5 rounded-full ${meta?.dotClass || 'bg-gray-400'}`}
                            />
                            <span>{formatPlatformLabel(ch.platform)}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {ch.posts.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-semibold">
                          {ch.impressions.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-semibold text-blue-700">
                          {ch.siteClicks.toLocaleString()}
                          {ch.fbClicks > 0 && (
                            <span className="ml-2 text-xs font-normal text-gray-500">
                              (platform: {ch.fbClicks.toLocaleString()})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-emerald-700">
                          {ch.ctr.toFixed(2)}%
                        </td>
                        <td className="py-3 pl-4">
                          <span className="font-semibold text-gray-900">
                            {ch.engagement.toLocaleString()}
                          </span>
                          <span className="ml-2 text-xs text-gray-500">
                            ({ch.reactions}r · {ch.comments}c · {ch.shares}s)
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Headline Strategy Performance */}
        <div className="bg-white/80 backdrop-blur-sm rounded-3xl shadow-xl border border-gray-200 p-8 mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-3xl font-black bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent">
                Headline Strategy Performance
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                All 4 headline framing variants ranked by impressions, human clicks, CTR, engagement, and read time
              </p>
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-800 border border-purple-200">
              4-way A/B test
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 text-xs font-bold uppercase text-gray-500">
                  <th className="py-3 pr-4">Headline Strategy</th>
                  <th className="py-3 px-4">Posts</th>
                  <th className="py-3 px-4">Impressions</th>
                  <th className="py-3 px-4">Human Clicks</th>
                  <th className="py-3 px-4">CTR</th>
                  <th className="py-3 px-4">Engagement</th>
                  <th className="py-3 px-4">Avg Time</th>
                  <th className="py-3 pl-4">Scroll</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {headlineVariantRows.map(v => {
                  const meta = VARIANT_META[v.variant];
                  const isZero = v.posts === 0;
                  return (
                    <tr
                      key={v.variant}
                      className={`hover:bg-purple-50/40 ${isZero ? 'opacity-60' : ''}`}
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta?.badgeClass || 'bg-gray-100 text-gray-700 border-gray-200'}`}
                          >
                            {formatVariantLabel(v.variant)}
                          </span>
                          <span className="text-xs font-mono text-gray-400">
                            {v.variant}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">{v.posts.toLocaleString()}</td>
                      <td className="py-3 px-4 font-semibold">
                        {v.impressions.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-semibold text-blue-700">
                        {v.siteClicks.toLocaleString()}
                        {v.fbClicks > 0 && (
                          <span className="ml-2 text-xs font-normal text-gray-500">
                            (FB: {v.fbClicks.toLocaleString()})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-bold text-emerald-700">
                        {v.ctr.toFixed(2)}%
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-gray-900">
                          {v.engagement.toLocaleString()}
                        </span>
                        <span className="ml-1.5 text-xs text-gray-500">
                          ({v.reactions}r · {v.comments}c · {v.shares}s)
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {formatTime(v.avgTimeOnPage)}
                      </td>
                      <td className="py-3 pl-4">{v.avgScrollDepth}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Facebook Page Cohort A/B */}
        <div className="bg-white/80 backdrop-blur-sm rounded-3xl shadow-xl border border-gray-200 p-8 mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-3xl font-black bg-gradient-to-r from-emerald-600 to-teal-600 bg-clip-text text-transparent">
                Facebook Page Cohort A/B
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                Link-Only Control vs Warm-Up Mix across Facebook pages
              </p>
            </div>
            {cohortCtrDelta !== null && (
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${
                  cohortCtrDelta >= 0
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                Warm-Up CTR lift: {cohortCtrDelta >= 0 ? '+' : ''}
                {cohortCtrDelta.toFixed(2)} pts
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            {/* Link-Only Control */}
            <div className="relative overflow-hidden bg-gradient-to-br from-slate-50 to-blue-50 rounded-2xl p-6 border-2 border-slate-200">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-800 mb-2">
                    Control · link_only
                  </span>
                  <h3 className="text-xl font-black text-slate-900">
                    Link-Only Control
                  </h3>
                </div>
                <div className="text-right">
                  <div className="text-3xl font-black text-emerald-700">
                    {linkOnlyCohort.ctr.toFixed(2)}%
                  </div>
                  <div className="text-xs font-semibold text-gray-500 uppercase">
                    CTR
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-200">
                <div>
                  <div className="text-xs font-semibold text-gray-500 uppercase">
                    Pages
                  </div>
                  <div className="text-lg font-bold text-gray-900">
                    {linkOnlyCohort.pagesCount.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-gray-500 uppercase">
                    Posts
                  </div>
                  <div className="text-lg font-bold text-gray-900">
                    {linkOnlyCohort.posts.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-gray-500 uppercase">
                    Impressions
                  </div>
                  <div className="text-lg font-bold text-gray-900">
                    {linkOnlyCohort.impressions.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-gray-500 uppercase">
                    Human Clicks
                  </div>
                  <div className="text-lg font-bold text-blue-700">
                    {linkOnlyCohort.siteClicks.toLocaleString()}
                  </div>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-gray-600">
                <span className="font-semibold">
                  Engagement: {linkOnlyCohort.engagement.toLocaleString()}
                </span>
                <span>
                  {linkOnlyCohort.reactions} reactions ·{' '}
                  {linkOnlyCohort.comments} comments · {linkOnlyCohort.shares}{' '}
                  shares
                </span>
              </div>
            </div>

            {/* Warm-Up Mix */}
            <div className="relative overflow-hidden bg-gradient-to-br from-emerald-50 to-teal-50 rounded-2xl p-6 border-2 border-emerald-200">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-200 text-emerald-900 mb-2">
                    Treatment · warmup
                  </span>
                  <h3 className="text-xl font-black text-emerald-900">
                    Warm-Up Mix
                  </h3>
                </div>
                <div className="text-right">
                  <div className="text-3xl font-black text-emerald-700">
                    {warmupCohort.ctr.toFixed(2)}%
                  </div>
                  <div className="text-xs font-semibold text-gray-500 uppercase">
                    CTR
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-emerald-200">
                <div>
                  <div className="text-xs font-semibold text-gray-500 uppercase">
                    Pages
                  </div>
                  <div className="text-lg font-bold text-gray-900">
                    {warmupCohort.pagesCount.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-gray-500 uppercase">
                    Posts
                  </div>
                  <div className="text-lg font-bold text-gray-900">
                    {warmupCohort.posts.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-gray-500 uppercase">
                    Impressions
                  </div>
                  <div className="text-lg font-bold text-gray-900">
                    {warmupCohort.impressions.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-gray-500 uppercase">
                    Human Clicks
                  </div>
                  <div className="text-lg font-bold text-blue-700">
                    {warmupCohort.siteClicks.toLocaleString()}
                  </div>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-emerald-200 flex items-center justify-between text-xs text-gray-600">
                <span className="font-semibold">
                  Engagement: {warmupCohort.engagement.toLocaleString()}
                </span>
                <span>
                  {warmupCohort.reactions} reactions · {warmupCohort.comments}{' '}
                  comments · {warmupCohort.shares} shares
                </span>
              </div>
            </div>
          </div>

          {extraCohorts.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-xs font-bold uppercase text-gray-500">
                    <th className="py-2 pr-4">Other Cohort</th>
                    <th className="py-2 px-4">Pages</th>
                    <th className="py-2 px-4">Posts</th>
                    <th className="py-2 px-4">Impressions</th>
                    <th className="py-2 px-4">Human Clicks</th>
                    <th className="py-2 px-4">CTR</th>
                    <th className="py-2 pl-4">Engagement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {extraCohorts.map(c => (
                    <tr key={c.cohort} className="hover:bg-emerald-50/40">
                      <td className="py-2 pr-4 font-bold text-gray-900">
                        {c.cohort}
                      </td>
                      <td className="py-2 px-4">
                        {c.pagesCount.toLocaleString()}
                      </td>
                      <td className="py-2 px-4">{c.posts.toLocaleString()}</td>
                      <td className="py-2 px-4 font-semibold">
                        {c.impressions.toLocaleString()}
                      </td>
                      <td className="py-2 px-4 font-semibold text-blue-700">
                        {c.siteClicks.toLocaleString()}
                      </td>
                      <td className="py-2 px-4 font-bold text-emerald-700">
                        {c.ctr.toFixed(2)}%
                      </td>
                      <td className="py-2 pl-4">
                        {c.engagement.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Facebook Page Performance */}
        <div className="bg-white/80 backdrop-blur-sm rounded-3xl shadow-xl border border-gray-200 p-8 mb-8">
          <h2 className="text-3xl font-black bg-gradient-to-r from-blue-600 to-cyan-600 bg-clip-text text-transparent mb-6">
            Facebook Page Performance
          </h2>
          {stats.pagePerformance.length === 0 ? (
            <p className="text-gray-500">No page data yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-xs font-bold uppercase text-gray-500">
                    <th className="py-3 pr-4">Page</th>
                    <th className="py-3 px-4">Sentiment</th>
                    <th className="py-3 px-4">Posts</th>
                    <th className="py-3 px-4">Impressions</th>
                    <th className="py-3 px-4">Site Clicks</th>
                    <th className="py-3 px-4">FB Clicks</th>
                    <th className="py-3 pl-4">CTR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {stats.pagePerformance.map(p => (
                    <tr key={p.pageName} className="hover:bg-blue-50/40">
                      <td className="py-3 pr-4 font-bold text-gray-900">
                        {p.pageName}
                      </td>
                      <td className="py-3 px-4 capitalize">
                        {p.sentimentBias || '—'}
                      </td>
                      <td className="py-3 px-4">{p.posts}</td>
                      <td className="py-3 px-4 font-semibold">
                        {p.impressions.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-semibold text-blue-700">
                        {p.siteClicks.toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        {p.fbClicks.toLocaleString()}
                      </td>
                      <td className="py-3 pl-4 font-bold text-emerald-700">
                        {p.ctr.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Sentiment Performance - Comparison Cards */}
        <div className="bg-white/80 backdrop-blur-sm rounded-3xl shadow-xl border border-gray-200 p-8 mb-8">
          <div className="flex items-center gap-3 mb-8">
            <div className="p-2 bg-gradient-to-br from-violet-500 to-purple-600 rounded-xl">
              <svg
                className="w-6 h-6 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z"
                />
              </svg>
            </div>
            <h2 className="text-3xl font-black bg-gradient-to-r from-violet-600 to-purple-600 bg-clip-text text-transparent">
              Sentiment Performance
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left-Leaning Content */}
            <div className="group relative overflow-hidden bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl p-6 border-2 border-blue-200 hover:border-blue-400 hover:shadow-lg transition-all duration-300">
              <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/10 rounded-full -mr-12 -mt-12"></div>
              <div className="relative">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg">
                    <svg
                      className="w-5 h-5 text-white"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M14 10l-2 1m0 0l-2-1m2 1v2.5M20 7l-2 1m2-1l-2-1m2 1v2.5M14 4l-2-1-2 1M4 7l2-1M4 7l2 1M4 7v2.5M12 21l-2-1m2 1l2-1m-2 1v-2.5M6 18l-2-1v-2.5M18 18l2-1v-2.5"
                      />
                    </svg>
                  </div>
                  <h3 className="text-xl font-black text-blue-700">
                    Left-Leaning Content
                  </h3>
                </div>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-700">
                      Total Clicks
                    </span>
                    <span className="text-2xl font-black text-blue-600">
                      {stats.sentimentPerformance.left.clicks.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-px bg-blue-200"></div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-700 flex items-center gap-1">
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      Avg Time
                    </span>
                    <span className="text-lg font-bold text-gray-900">
                      {formatTime(
                        stats.sentimentPerformance.left.avgTimeOnPage
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-700 flex items-center gap-1">
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 14l-7 7m0 0l-7-7m7 7V3"
                        />
                      </svg>
                      Scroll Depth
                    </span>
                    <span className="text-lg font-bold text-gray-900">
                      {Math.round(
                        stats.sentimentPerformance.left.avgScrollDepth
                      )}
                      %
                    </span>
                  </div>
                  <div className="pt-2">
                    <div className="overflow-hidden h-3 rounded-full bg-blue-200">
                      <div
                        className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full transition-all duration-500"
                        style={{
                          width: `${stats.sentimentPerformance.left.avgScrollDepth}%`,
                        }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right-Leaning Content */}
            <div className="group relative overflow-hidden bg-gradient-to-br from-red-50 to-orange-50 rounded-2xl p-6 border-2 border-red-200 hover:border-red-400 hover:shadow-lg transition-all duration-300">
              <div className="absolute top-0 right-0 w-24 h-24 bg-red-500/10 rounded-full -mr-12 -mt-12"></div>
              <div className="relative">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-gradient-to-br from-red-500 to-red-600 rounded-lg">
                    <svg
                      className="w-5 h-5 text-white"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                      />
                    </svg>
                  </div>
                  <h3 className="text-xl font-black text-red-700">
                    Right-Leaning Content
                  </h3>
                </div>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-700">
                      Total Clicks
                    </span>
                    <span className="text-2xl font-black text-red-600">
                      {stats.sentimentPerformance.right.clicks.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-px bg-red-200"></div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-700 flex items-center gap-1">
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      Avg Time
                    </span>
                    <span className="text-lg font-bold text-gray-900">
                      {formatTime(
                        stats.sentimentPerformance.right.avgTimeOnPage
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-700 flex items-center gap-1">
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 14l-7 7m0 0l-7-7m7 7V3"
                        />
                      </svg>
                      Scroll Depth
                    </span>
                    <span className="text-lg font-bold text-gray-900">
                      {Math.round(
                        stats.sentimentPerformance.right.avgScrollDepth
                      )}
                      %
                    </span>
                  </div>
                  <div className="pt-2">
                    <div className="overflow-hidden h-3 rounded-full bg-red-200">
                      <div
                        className="h-full bg-gradient-to-r from-red-500 to-orange-500 rounded-full transition-all duration-500"
                        style={{
                          width: `${stats.sentimentPerformance.right.avgScrollDepth}%`,
                        }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Platform Breakdown - Modern Bars */}
        <div className="bg-white/80 backdrop-blur-sm rounded-3xl shadow-xl border border-gray-200 p-8 mb-8">
          <div className="flex items-center gap-3 mb-8">
            <div className="p-2 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl">
              <svg
                className="w-6 h-6 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"
                />
              </svg>
            </div>
            <h2 className="text-3xl font-black bg-gradient-to-r from-cyan-600 to-blue-600 bg-clip-text text-transparent">
              Platform Breakdown
            </h2>
          </div>
          <div className="space-y-6">
            {stats.platformBreakdown.map((platform, index) => {
              const gradients = [
                'from-blue-500 to-cyan-500',
                'from-purple-500 to-pink-500',
                'from-orange-500 to-red-500',
                'from-emerald-500 to-teal-500',
                'from-violet-500 to-purple-500',
              ];
              const bgGradients = [
                'from-blue-50 to-cyan-50',
                'from-purple-50 to-pink-50',
                'from-orange-50 to-red-50',
                'from-emerald-50 to-teal-50',
                'from-violet-50 to-purple-50',
              ];
              const gradient = gradients[index % gradients.length];
              const bgGradient = bgGradients[index % bgGradients.length];

              return (
                <div
                  key={platform.platform}
                  className={`group relative overflow-hidden bg-gradient-to-r ${bgGradient} rounded-2xl p-5 border border-gray-200 hover:shadow-lg transition-all duration-300`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-3 h-3 rounded-full bg-gradient-to-r ${gradient}`}
                      ></div>
                      <span className="font-bold text-gray-900 capitalize text-lg">
                        {platform.platform}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-gray-600">
                        {platform.clicks.toLocaleString()} clicks
                      </span>
                      <span
                        className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-bold bg-gradient-to-r ${gradient} text-white shadow-sm`}
                      >
                        {Math.round(platform.percentage)}%
                      </span>
                    </div>
                  </div>
                  <div className="relative w-full h-4 bg-white/50 rounded-full overflow-hidden shadow-inner">
                    <div
                      className={`absolute inset-y-0 left-0 bg-gradient-to-r ${gradient} rounded-full transition-all duration-700 ease-out`}
                      style={{ width: `${platform.percentage}%` }}
                    >
                      <div className="absolute inset-0 bg-white/20"></div>
                    </div>
                  </div>
                </div>
              );
            })}
            {stats.platformBreakdown.length === 0 && (
              <div className="text-center py-12">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gray-100 mb-4">
                  <svg
                    className="w-8 h-8 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                    />
                  </svg>
                </div>
                <p className="text-gray-500 font-medium">
                  No platform data available yet
                </p>
                <p className="text-sm text-gray-400 mt-1">
                  Start posting content to see platform analytics
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Top Content */}
        <div className="relative overflow-hidden bg-white/70 backdrop-blur-xl rounded-3xl shadow-xl border border-purple-100/50 p-8">
          {/* Gradient background */}
          <div className="absolute inset-0 bg-gradient-to-br from-purple-50/30 via-transparent to-blue-50/30 pointer-events-none" />

          <div className="relative">
            <div className="flex items-center gap-4 mb-8">
              <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 shadow-lg">
                <span className="text-2xl">🏆</span>
              </div>
              <div>
                <h2 className="text-3xl font-black bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent">
                  Top Performing Content
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  Last 30 days ranked by total clicks
                </p>
              </div>
            </div>

            {stats.topContent.length === 0 ? (
              <div className="text-center py-16">
                <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-gradient-to-br from-purple-100 to-indigo-100 mb-6">
                  <span className="text-4xl">📊</span>
                </div>
                <p className="text-xl font-semibold text-gray-700 mb-2">
                  No content data yet
                </p>
                <p className="text-gray-500">
                  Publish some content to see analytics!
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {stats.topContent.map((content, index) => (
                  <div
                    key={content.contentId}
                    className="group relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-2xl border border-gray-200/50 hover:border-purple-300/50 hover:shadow-xl transition-all duration-300 hover:-translate-y-1"
                  >
                    {/* Rank badge */}
                    <div className="absolute top-4 left-4 flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-indigo-600 text-white font-black text-sm shadow-lg">
                      {index + 1}
                    </div>

                    <div className="p-6 pl-16">
                      {/* Headline */}
                      <h3 className="text-lg font-bold text-gray-900 mb-4 group-hover:text-purple-600 transition-colors line-clamp-2">
                        {content.headline}
                      </h3>

                      {/* Metrics grid */}
                      <div className="grid grid-cols-3 gap-4 mb-4">
                        <div className="flex items-center gap-3 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-3">
                          <div className="flex-shrink-0">
                            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-md">
                              <span className="text-lg">👆</span>
                            </div>
                          </div>
                          <div>
                            <div className="text-2xl font-black bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                              {content.clicks}
                            </div>
                            <div className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                              Clicks
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl p-3">
                          <div className="flex-shrink-0">
                            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center shadow-md">
                              <span className="text-lg">⏱️</span>
                            </div>
                          </div>
                          <div>
                            <div className="text-2xl font-black bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                              {formatTime(content.avgTimeOnPage)}
                            </div>
                            <div className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                              Avg Time
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 bg-gradient-to-br from-emerald-50 to-teal-50 rounded-xl p-3">
                          <div className="flex-shrink-0">
                            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-md">
                              <span className="text-lg">📜</span>
                            </div>
                          </div>
                          <div>
                            <div className="text-2xl font-black bg-gradient-to-r from-emerald-600 to-teal-600 bg-clip-text text-transparent">
                              {Math.round(content.avgScrollDepth)}%
                            </div>
                            <div className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                              Scroll
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="flex gap-3">
                        <Link
                          href={`/${content.slug}`}
                          target="_blank"
                          className="flex-1 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl font-bold hover:from-blue-700 hover:to-indigo-700 hover:scale-105 transition-all duration-300 shadow-md hover:shadow-lg text-center text-sm"
                        >
                          View Article →
                        </Link>
                        <Link
                          href={`/dashboard/analytics/content/${content.contentId}`}
                          className="flex-1 px-4 py-2.5 bg-white border-2 border-purple-200 text-purple-600 rounded-xl font-bold hover:bg-purple-50 hover:border-purple-300 hover:scale-105 transition-all duration-300 shadow-md hover:shadow-lg text-center text-sm"
                        >
                          Detailed Analytics
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

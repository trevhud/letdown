import { notFound } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { getDB, hydrateContent, type GeneratedContentRow } from '@/lib/db';
import { Metadata } from 'next';
import Image from 'next/image';
import { ReviewBanner } from '@/components/ReviewBanner';
import { ClickTracker } from '@/components/ClickTracker';
import { ShareButton } from '@/components/ShareButton';

export const dynamic = 'force-dynamic';

type ContentWithTopic = GeneratedContentRow & {
  image_strategy?: string | null;
  trending_topics?: { topic: string; title?: string } | null;
};

// Shared function to fetch content (used by both metadata and page)
async function getContent(slug: string) {
  const user = await getSessionUser();
  const db = await getDB();

  const row = user
    ? await db
        .prepare(
          `SELECT gc.*, tt.topic as topic_title
           FROM generated_content gc
           LEFT JOIN trending_topics tt ON tt.id = gc.topic_id
           WHERE gc.slug = ?
           LIMIT 1`
        )
        .bind(slug)
        .first<Record<string, unknown>>()
    : await db
        .prepare(
          `SELECT gc.*, tt.topic as topic_title
           FROM generated_content gc
           LEFT JOIN trending_topics tt ON tt.id = gc.topic_id
           WHERE gc.slug = ? AND gc.status = 'published'
           LIMIT 1`
        )
        .bind(slug)
        .first<Record<string, unknown>>();

  const hydrated = hydrateContent(row);
  const content: ContentWithTopic | null = hydrated
    ? {
        ...hydrated,
        trending_topics: row?.topic_title
          ? { topic: String(row.topic_title), title: String(row.topic_title) }
          : null,
      }
    : null;

  return { content, user };
}

// Generate Open Graph metadata for social sharing
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { content } = await getContent(slug);

  if (!content) {
    return {
      title: 'Content Not Found',
    };
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org';
  const ogImageUrl = content.image_url
    ? content.image_url.startsWith('http')
      ? content.image_url
      : `${baseUrl}${content.image_url}`
    : null;

  return {
    title: content.headline,
    description:
      'Warning: You clicked on fake news. Learn how to spot manipulation tactics.',
    alternates: {
      canonical: `${baseUrl}/${slug}`,
    },
    openGraph: {
      title: content.headline,
      description: content.headline, // Use headline as description for maximum effect
      images: ogImageUrl ? [{ url: ogImageUrl }] : [],
      url: `${baseUrl}/${slug}`,
      type: 'article',
      siteName: 'Letdown',
    },
    twitter: {
      card: 'summary_large_image',
      title: content.headline,
      description: content.headline,
      images: ogImageUrl ? [ogImageUrl] : [],
    },
    other: {
      'fb:app_id': process.env.FACEBOOK_APP_ID || '1344883130627964',
    },
  };
}

export default async function RevealPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { slug } = await params;
  const { content, user } = await getContent(slug);
  const search = await searchParams;

  if (!content) {
    notFound();
  }

  const isAdmin = !!user;
  const isPending = content.status === 'pending';
  const isApproved = content.status === 'approved';
  const isRejected = content.status === 'rejected';

  // Extract UTM parameters for click tracking
  const utmParams = {
    utm_source:
      typeof search.utm_source === 'string' ? search.utm_source : undefined,
    utm_account:
      typeof search.utm_account === 'string' ? search.utm_account : undefined,
    utm_model:
      typeof search.utm_model === 'string' ? search.utm_model : undefined,
    utm_variant:
      typeof search.utm_variant === 'string' ? search.utm_variant : undefined,
  };

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org';
  const pageUrl = `${baseUrl}/${slug}`;
  const ogImageUrl = content.image_url
    ? content.image_url.startsWith('http')
      ? content.image_url
      : `${baseUrl}${content.image_url}`
    : undefined;

  const claimReviewJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ClaimReview',
    url: pageUrl,
    claimReviewed: content.headline,
    datePublished: content.created_at || undefined,
    author: {
      '@type': 'Organization',
      name: 'Letdown',
      url: baseUrl,
    },
    reviewRating: {
      '@type': 'Rating',
      ratingValue: 1,
      bestRating: 5,
      worstRating: 1,
      alternateName: 'Fabricated Clickbait (Media Literacy Demonstration)',
    },
    itemReviewed: {
      '@type': 'Claim',
      name: content.headline,
      appearance: {
        '@type': 'CreativeWork',
        url: pageUrl,
        ...(ogImageUrl ? { image: ogImageUrl } : {}),
      },
    },
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50 to-blue-50">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(claimReviewJsonLd) }}
      />
      {/* Click Tracking */}
      <ClickTracker contentId={content.id} slug={slug} utmParams={utmParams} />

      {/* Admin Review Banner */}
      {isAdmin &&
        (content.status === 'pending' ||
          content.status === 'approved' ||
          content.status === 'rejected') && (
          <ReviewBanner contentId={content.id} status={content.status} />
        )}

      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-red-600/90 via-orange-600/90 to-red-700/90 text-white py-24 md:py-32 overflow-hidden">
        {/* Animated background gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-yellow-500/20 via-red-500/20 to-orange-500/20 animate-pulse"></div>

        <div className="relative container mx-auto px-4 text-center">
          <h1 className="text-6xl md:text-8xl font-black mb-8 tracking-tight">
            Warning!
          </h1>
          <h1 className="text-6xl md:text-8xl font-black mb-8 tracking-tight">
            You Just Clicked on Fake News
          </h1>
          <div className="max-w-3xl mx-auto bg-white/10 backdrop-blur-lg rounded-2xl p-8 border border-white/20 shadow-2xl">
            <p className="text-2xl md:text-3xl font-light leading-relaxed">
              It happens to all of us. Here&apos;s why that matters — and how to
              spot it next time.
            </p>
          </div>
        </div>
      </section>

      {/* You're Not Alone Section */}
      <section className="container mx-auto px-4 py-16 md:py-20">
        <div className="max-w-4xl mx-auto">
          <div className="bg-white/90 backdrop-blur-md p-8 md:p-12 rounded-3xl shadow-xl border border-purple-200">
            <h2 className="text-3xl md:text-4xl font-black mb-6 text-gray-900">
              You&apos;re Not Alone — And It&apos;s Not Your Fault
            </h2>

            <div className="space-y-6 text-lg md:text-xl text-gray-800 leading-relaxed">
              <p>
                If you&apos;re feeling foolish right now, take a breath.{' '}
                <strong>This happens to everyone</strong> — including experts,
                fact-checkers, and people who consider themselves media-savvy.
              </p>

              <p>
                Here&apos;s what research shows: clicking on misleading content
                isn&apos;t about intelligence. It&apos;s about{' '}
                <strong>
                  human psychology meeting billion-dollar technology
                </strong>{' '}
                designed specifically to exploit it.
              </p>

              <div className="bg-blue-50/50 border-l-4 border-blue-500 p-6 rounded-r-2xl my-8">
                <p className="font-semibold text-gray-900 mb-3">
                  The Science Behind It:
                </p>
                <ul className="space-y-3">
                  <li className="flex items-start">
                    <span className="text-blue-600 font-bold mr-3 mt-1">→</span>
                    <span>
                      <strong>Confirmation bias</strong> makes us accept
                      information that confirms what we already believe
                    </span>
                  </li>
                  <li className="flex items-start">
                    <span className="text-blue-600 font-bold mr-3 mt-1">→</span>
                    <span>
                      <strong>Emotional triggers</strong> (fear, anger,
                      excitement) drive impulsive clicks before our analytical
                      thinking kicks in
                    </span>
                  </li>
                  <li className="flex items-start">
                    <span className="text-blue-600 font-bold mr-3 mt-1">→</span>
                    <span>
                      <strong>Familiarity heuristics</strong> make us trust
                      content that looks or sounds like things we&apos;ve seen
                      before
                    </span>
                  </li>
                  <li className="flex items-start">
                    <span className="text-blue-600 font-bold mr-3 mt-1">→</span>
                    <span>
                      <strong>Inattention, not intention</strong> — most people
                      who share misinformation simply aren&apos;t paying close
                      attention
                    </span>
                  </li>
                </ul>
              </div>

              <p>
                But here&apos;s the worst part:{' '}
                <strong>
                  social media algorithms amplify every one of these biases
                </strong>
                . They&apos;re engineered to show you content that triggers
                emotional reactions, because emotional reactions mean
                engagement, and engagement means profit.
              </p>

              <p>
                As of 2025, the attention economy is worth{' '}
                <strong>over $400 billion</strong>. Companies like Meta, Google,
                and ByteDance deploy sophisticated AI systems to maximize your
                time on their platforms — and they&apos;re very, very good at
                it.
              </p>

              <div className="bg-yellow-50/50 border-l-4 border-yellow-500 p-6 rounded-r-2xl my-8">
                <p className="font-semibold text-gray-900 mb-2">
                  And it&apos;s getting worse.
                </p>
                <p>
                  In January 2025, Meta eliminated its third-party fact-checking
                  program and moved to a &quot;Community Notes&quot; model
                  that&apos;s easily gamed. They removed restrictions on
                  political content and relocated their content moderation
                  teams. Translation:{' '}
                  <strong>
                    the platforms have essentially given up on fighting
                    misinformation
                  </strong>
                  .
                </p>
              </div>

              <p className="text-2xl font-bold text-gray-900 mt-8">
                We&apos;re no match for these systems individually. But we can
                learn to recognize the patterns.
              </p>

              <p>
                That&apos;s what Letdown is about. Not shaming you for clicking
                — <strong>teaching you what to look for next time</strong>.
                Because once you understand the tactics, you start to see them
                everywhere.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* The Headline */}
      <section className="container mx-auto px-4 py-16 md:py-24">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-4xl md:text-5xl font-black mb-8 text-center bg-gradient-to-r from-red-600 to-orange-600 bg-clip-text text-transparent">
            The Headline You Clicked:
          </h2>
          <div className="group bg-white/80 backdrop-blur-sm p-10 rounded-3xl shadow-xl border-4 border-red-500 hover:shadow-2xl hover:border-red-600 transition-all duration-300">
            <p className="text-2xl md:text-3xl font-black text-gray-900 leading-relaxed">
              {content.headline}
            </p>
          </div>
        </div>
      </section>

      {/* Image with attribution */}
      {content.image_url && (
        <section className="container mx-auto px-4 py-12">
          <div className="max-w-4xl mx-auto">
            <div className="relative w-full aspect-video rounded-3xl shadow-2xl border-4 border-purple-200 overflow-hidden hover:scale-[1.02] transition-transform duration-300">
              <Image
                src={content.image_url}
                alt={content.headline}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 80vw, 1200px"
                priority
              />
            </div>
            {/* Attribution for Wikimedia Commons images */}
            {content.image_source === 'wikimedia' &&
              content.image_attribution && (
                <div className="mt-4 text-sm text-gray-600 text-center">
                  <p>
                    {content.image_attribution}
                    {content.image_license && content.image_license_url ? (
                      <>
                        {' • '}
                        <a
                          href={content.image_license_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:text-blue-800 underline"
                        >
                          {content.image_license}
                        </a>
                      </>
                    ) : content.image_license ? (
                      <> • {content.image_license}</>
                    ) : null}
                  </p>
                </div>
              )}
          </div>
        </section>
      )}

      {/* The Truth */}
      <section className="bg-gradient-to-br from-white to-blue-50/30 py-16 md:py-24">
        <div className="container mx-auto px-4">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-4xl md:text-5xl font-black mb-8 text-center bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              The Truth:
            </h2>
            <div className="bg-white/80 backdrop-blur-sm p-10 rounded-3xl shadow-xl border border-blue-100 hover:shadow-2xl transition-shadow duration-300">
              <p className="text-xl md:text-2xl text-gray-800 leading-relaxed whitespace-pre-line">
                {content.explainer_text}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Admin Metadata Section (only visible to authenticated users) */}
      {isAdmin && (
        <section className="container mx-auto px-4 py-16 md:py-24 bg-gray-100">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-4xl md:text-5xl font-black mb-12 text-center bg-gradient-to-r from-gray-700 to-gray-900 bg-clip-text text-transparent">
              📊 Admin Metadata
            </h2>
            <div className="bg-white/90 backdrop-blur-sm p-10 rounded-3xl shadow-xl border border-gray-200">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                    Content ID
                  </h3>
                  <p className="text-lg text-gray-900 font-mono">
                    {content.id}
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                    Status
                  </h3>
                  <p className="text-lg font-bold text-gray-900">
                    {content.status}
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                    Sentiment
                  </h3>
                  <p className="text-lg text-gray-900">{content.sentiment}</p>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                    AI Model
                  </h3>
                  <p className="text-lg text-gray-900">
                    {content.ai_model} ({content.ai_provider})
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                    Temperature
                  </h3>
                  <p className="text-lg text-gray-900">
                    {content.ai_temperature}
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                    Image Strategy
                  </h3>
                  <p className="text-lg text-gray-900">
                    {content.image_strategy}
                  </p>
                </div>
                {content.person_mentioned && (
                  <div>
                    <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                      Person Mentioned
                    </h3>
                    <p className="text-lg text-gray-900">
                      {content.person_mentioned}
                    </p>
                  </div>
                )}
                <div>
                  <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                    Image Source
                  </h3>
                  <p className="text-lg text-gray-900">
                    {content.image_source}
                  </p>
                </div>
                <div className="md:col-span-2">
                  <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                    Created At
                  </h3>
                  <p className="text-lg text-gray-900">
                    {content.created_at
                      ? new Date(content.created_at).toLocaleString('en-US', {
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                          timeZoneName: 'short',
                        })
                      : 'N/A'}
                  </p>
                </div>
                {content.trending_topics && (
                  <div className="md:col-span-2">
                    <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                      Source Topic
                    </h3>
                    <p className="text-lg text-gray-900">
                      {content.trending_topics.title}
                    </p>
                  </div>
                )}
                {content.source_url && (
                  <div className="md:col-span-2">
                    <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                      Original Story URL
                    </h3>
                    <a
                      href={content.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-lg text-blue-600 hover:text-blue-800 underline break-all"
                    >
                      {content.source_url}
                    </a>
                  </div>
                )}
                {content.replicate_url && (
                  <div className="md:col-span-2">
                    <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-2">
                      Replicate URL
                    </h3>
                    <a
                      href={content.replicate_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-lg text-blue-600 hover:text-blue-800 underline break-all"
                    >
                      {content.replicate_url}
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Manipulation Tactics */}
      {content.manipulation_tactics &&
        content.manipulation_tactics.length > 0 && (
          <section className="container mx-auto px-4 py-16 md:py-24">
            <div className="max-w-5xl mx-auto">
              <h2 className="text-4xl md:text-5xl font-black mb-12 text-center bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                The Tactics Used:
              </h2>
              <div className="space-y-6">
                {content.manipulation_tactics.map(
                  (tactic: string, idx: number) => (
                    <div
                      key={idx}
                      className="group flex items-start bg-white/70 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-purple-100 hover:shadow-2xl hover:border-purple-300 transition-all duration-300 hover:-translate-y-1"
                    >
                      <div className="bg-purple-500 text-white text-2xl font-black rounded-2xl w-14 h-14 flex items-center justify-center mr-6 flex-shrink-0 shadow-lg group-hover:scale-110 transition-transform duration-300">
                        {idx + 1}
                      </div>
                      <p className="text-xl text-gray-800 leading-relaxed">
                        {tactic}
                      </p>
                    </div>
                  )
                )}
              </div>
            </div>
          </section>
        )}

      {/* Original Story Link */}
      {content.source_url && (
        <section className="container mx-auto px-4 py-16 md:py-24">
          <div className="max-w-5xl mx-auto">
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-8 rounded-3xl shadow-xl border border-blue-400">
              <h3 className="text-2xl md:text-3xl font-black text-white mb-4 text-center">
                Read the Real Story
              </h3>
              <p className="text-lg text-white/90 mb-6 text-center">
                Our headline was inspired by this real news article. Compare
                what you clicked with the actual story:
              </p>
              <div className="text-center">
                <a
                  href={content.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 bg-white text-blue-600 px-8 py-4 rounded-full text-lg font-bold hover:bg-blue-50 hover:scale-105 transition-all duration-300 shadow-lg"
                >
                  <span>View Original Article</span>
                  <span className="text-xl">→</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Sources */}
      {content.sources &&
        Array.isArray(content.sources) &&
        content.sources.length > 0 && (
          <section className="bg-gradient-to-br from-slate-800 via-gray-800 to-slate-900 py-16 md:py-24">
            <div className="container mx-auto px-4">
              <div className="max-w-5xl mx-auto">
                <h2 className="text-4xl md:text-5xl font-black mb-12 text-center bg-gradient-to-r from-green-400 to-teal-400 bg-clip-text text-transparent">
                  Verified Sources:
                </h2>
                <div className="space-y-4">
                  {(
                    content.sources as Array<{
                      url: string;
                      title: string;
                      source?: string;
                      credibility?: string;
                    }>
                  ).map((source, idx: number) => (
                    <div
                      key={idx}
                      className="group bg-white/10 backdrop-blur-md p-6 rounded-2xl border border-white/20 hover:bg-white/15 hover:border-white/40 transition-all duration-300"
                    >
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-baseline justify-between gap-4 text-white hover:text-green-300 transition-colors duration-300"
                      >
                        <span className="text-lg font-bold flex-1">
                          {source.title}
                        </span>
                        <span className="text-sm text-green-400 font-semibold bg-green-400/10 px-3 py-1 rounded-full">
                          {source.source || source.credibility}
                        </span>
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

      {/* Share CTA */}
      <section className="relative bg-gradient-to-br from-purple-700 via-blue-700 to-indigo-800 text-white py-20 md:py-24 overflow-hidden">
        {/* Animated background */}
        <div className="absolute inset-0 bg-gradient-to-br from-purple-500/20 via-transparent to-blue-500/20 animate-pulse"></div>

        <div className="relative container mx-auto px-4 text-center">
          <h2 className="text-4xl md:text-5xl font-black mb-6">
            Help Others See Through the Noise
          </h2>
          <p className="text-xl md:text-2xl mb-10 max-w-3xl mx-auto font-light leading-relaxed">
            Share this to help friends and family recognize misinformation
          </p>
          <ShareButton url={pageUrl} headline={content.headline} />
        </div>
      </section>
    </main>
  );
}

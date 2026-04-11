# Letdown - Implementation Plan

This document provides a detailed, phase-by-phase implementation plan for the Letdown media literacy project.

## Table of Contents

1. [Extensible Social Media Architecture](#extensible-social-media-architecture)
2. [Phase 0: Project Setup](#phase-0-project-setup)
3. [Phase 1: Core Infrastructure](#phase-1-core-infrastructure)
4. [Phase 2: AI Integration](#phase-2-ai-integration)
5. [Phase 3: Social Media (Facebook First)](#phase-3-social-media-facebook-first)
6. [Phase 4: Trending & Automation](#phase-4-trending--automation)
7. [Phase 5: Analytics & Donations](#phase-5-analytics--donations)
8. [Phase 6: Testing & Launch](#phase-6-testing--launch)
9. [Adding New Social Platforms](#adding-new-social-platforms)

---

## Extensible Social Media Architecture

### Why Facebook First?

X (Twitter) API costs **$200/month minimum** for posting capabilities. Facebook Graph API is **free** with only setup requirements (business verification + app review). We'll start with Facebook and design the architecture to make adding X or other platforms trivial when budget allows.

### Dependency Injection Pattern

Every social platform implements the same interface. Adding a new platform requires:

1. ✅ Create new class implementing `ISocialMediaPoster`
2. ✅ Register in DI container
3. ✅ Add to config
4. ❌ **NO changes to business logic or workflow code**

### Interface Design

```typescript
// Single contract all platforms must follow
export interface ISocialMediaPoster {
  post(content: PostContent): Promise<PostResult>;
  getPlatform(): 'facebook' | 'x' | 'instagram' | 'threads' | 'bluesky';
}

// Platform-agnostic workflow
const poster = container.resolve<ISocialMediaPoster>('FacebookPoster');
await poster.post({ headline, imageUrl, revealUrl });
```

### Adding New Platforms is a 3-Step Process

**Example: Adding X (Twitter) later**

```typescript
// 1. Implement the interface (new file: XPoster.ts)
@injectable()
export class XPoster implements ISocialMediaPoster {
  getPlatform() {
    return 'x' as const;
  }
  async post(content: PostContent): Promise<PostResult> {
    // X-specific API logic
  }
}

// 2. Register in DI container (di-container.ts)
container.register<ISocialMediaPoster>('XPoster', {
  useClass: XPoster,
});

// 3. Update config (constants.ts)
CONFIG.POSTING.platforms = ['facebook', 'x'];
```

**That's it!** The automation workflow automatically picks up the new platform. No other code changes needed.

### Supported Future Platforms

The architecture supports adding:

- ✅ X (Twitter) - When budget allows ($200/month)
- ✅ Instagram - Via Facebook Graph API (free)
- ✅ Threads - Via Instagram API (free)
- ✅ LinkedIn - Organic posting API (free)
- ✅ BlueSky - Open API (free)
- ✅ Mastodon - Open API (free)
- ✅ Reddit - Via API ($0.24 per 1K requests)

Each platform is isolated and swappable. One platform failing doesn't affect others.

---

## Phase 0: Project Setup

**Goal:** Initialize the project with all necessary tools and configurations.

### Step 0.1: Initialize Next.js Project

```bash
# Create Next.js 15 app with TypeScript, Tailwind, App Router
npx create-next-app@latest . --typescript --tailwind --app --import-alias "@/*" --eslint

# Install additional dependencies
npm install @supabase/supabase-js @supabase/ssr
npm install @vercel/ai ai
npm install replicate
npm install stripe @stripe/stripe-js
npm install zod
npm install tsyringe reflect-metadata
npm install -D @types/node
```

### Step 0.2: Initialize Supabase

```bash
# Initialize Supabase locally
supabase init

# Link to remote project (or create new one)
supabase link --project-ref <your-project-ref>

# Start local development
supabase start
```

### Step 0.3: Environment Setup

Create `.env.local`:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# AI Services
ANTHROPIC_API_KEY=
REPLICATE_API_KEY=

# Social Media (add when ready)
X_API_KEY=
X_API_SECRET=
X_BEARER_TOKEN=
FACEBOOK_APP_ID=
FACEBOOK_APP_SECRET=

# Payments (add when ready)
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=

# Automation
CRON_SECRET=
```

### Step 0.4: TypeScript Configuration

Update `tsconfig.json`:

```json
{
  "compilerOptions": {
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "types": ["reflect-metadata"]
    // ... other options
  }
}
```

### Step 0.5: Project Structure

Create folder structure:

```bash
mkdir -p src/{services/{interfaces,trending,content,images,social,analytics,payments},lib,types,config}
mkdir -p src/app/{api/{cron,trending,content,social,analytics,donate},'(public)/{reveal,transparency}','(admin)/dashboard'}
mkdir -p supabase/migrations
```

**Deliverables:**

- ✅ Next.js 15 project initialized
- ✅ Dependencies installed
- ✅ Supabase linked and running locally
- ✅ Environment variables configured
- ✅ Folder structure created

---

## Phase 1: Core Infrastructure

**Goal:** Build the foundation with DI container, types, database schema, and basic pages.

### Step 1.1: Define TypeScript Types

**File:** `src/types/trending.ts`

```typescript
export interface TrendingTopic {
  id: string;
  topic: string;
  platform: 'x' | 'facebook';
  sentimentScore: number;
  engagementScore: number;
  fetchedAt: Date;
}
```

**File:** `src/types/content.ts`

```typescript
export interface GeneratedContent {
  id: string;
  topicId: string;
  headline: string;
  imageUrl: string;
  sentiment: 'left' | 'right';
  explainerText: string;
  createdAt: Date;
}
```

**File:** `src/types/post.ts`

```typescript
export interface SocialPost {
  id: string;
  contentId: string;
  platform: 'x' | 'facebook';
  accountName: string;
  postUrl?: string;
  status: 'pending' | 'posted' | 'failed';
  postedAt?: Date;
}
```

**File:** `src/types/analytics.ts`

```typescript
export interface Click {
  id: string;
  postId: string;
  clickedAt: Date;
  userAgent: string;
  referrer?: string;
  sessionId: string;
}

export interface Metrics {
  totalClicks: number;
  totalPosts: number;
  conversionRate: number;
  topTopics: { topic: string; clicks: number }[];
}
```

**File:** `src/types/donation.ts`

```typescript
export interface Donation {
  id: string;
  postId?: string;
  amount: number;
  currency: string;
  stripeSessionId: string;
  status: 'pending' | 'completed' | 'failed';
  donorEmail?: string;
  createdAt: Date;
}
```

### Step 1.2: Database Schema

**File:** `supabase/migrations/001_initial_schema.sql`

```sql
-- Trending topics cache (multi-source, partisan-aware)
CREATE TABLE trending_topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic TEXT NOT NULL,
  source TEXT NOT NULL, -- 'x', 'google-trends', 'reddit', etc.
  sentiment_bias TEXT CHECK (sentiment_bias IN ('left', 'right', 'neutral')),
  sentiment_score FLOAT DEFAULT 0,
  engagement_score INTEGER DEFAULT 0,
  fetched_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Generated content (with AI metadata for tracking and human review workflow)
CREATE TABLE generated_content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id UUID REFERENCES trending_topics(id) ON DELETE CASCADE,
  headline TEXT NOT NULL,
  slug TEXT UNIQUE, -- URL-safe slug: 'you-wont-believe-what-biden-just-banned'
  image_url TEXT, -- Permanent URL from Supabase Storage
  replicate_url TEXT, -- Original Replicate URL (7-day backup)
  sentiment TEXT NOT NULL CHECK (sentiment IN ('left', 'right', 'neutral')),
  explainer_text TEXT,
  manipulation_tactics TEXT[], -- Array of tactics used
  sources JSONB, -- Array of {title, url, credibility}
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'published')),
  reviewed_at TIMESTAMPTZ,
  reviewed_by TEXT,
  ai_model TEXT, -- 'claude-3-7-sonnet', 'gpt-4-turbo', etc.
  ai_provider TEXT, -- 'anthropic', 'openai', 'google'
  ai_temperature FLOAT,
  prompt_variant TEXT, -- 'provocative', 'factual', etc.
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Facebook pages (database-backed, scales to hundreds)
CREATE TABLE facebook_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id TEXT UNIQUE NOT NULL,
  page_name TEXT NOT NULL,
  access_token TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ,
  category TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'banned', 'rate_limited', 'disabled')),
  posts_count INTEGER DEFAULT 0,
  posts_today INTEGER DEFAULT 0,
  last_post_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Facebook token management (auto-refresh)
CREATE TABLE facebook_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id TEXT NOT NULL REFERENCES facebook_pages(page_id) ON DELETE CASCADE,
  access_token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  last_refreshed_at TIMESTAMPTZ DEFAULT NOW(),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'expiring', 'expired'))
);

-- Social media posts (with AI and UTM metadata)
CREATE TABLE posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID REFERENCES generated_content(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('facebook', 'x', 'instagram', 'threads', 'linkedin', 'bluesky')),
  account_id UUID, -- References facebook_pages or other platform accounts
  account_name TEXT NOT NULL,
  post_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'posted', 'failed')),
  utm_source TEXT, -- Platform identifier
  utm_account TEXT, -- Account name
  utm_model TEXT, -- AI model used
  utm_variant TEXT, -- Prompt variant
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Click tracking (comprehensive attribution)
CREATE TABLE clicks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
  clicked_at TIMESTAMPTZ DEFAULT NOW(),
  user_agent TEXT,
  referrer TEXT,
  session_id TEXT NOT NULL,
  utm_source TEXT, -- From URL params
  utm_account TEXT,
  utm_model TEXT,
  utm_variant TEXT,
  time_on_page INTEGER, -- Seconds
  scroll_depth INTEGER -- Percentage
);

-- Engagement tracking
CREATE TABLE engagements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('share', 'comment', 'like')),
  platform_data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Donations
CREATE TABLE donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID REFERENCES posts(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  stripe_session_id TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
  donor_email TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Configuration
CREATE TABLE config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Account rotation state (database-backed)
CREATE TABLE account_rotation_state (
  platform TEXT PRIMARY KEY,
  current_index INTEGER DEFAULT 0,
  last_used_at TIMESTAMPTZ DEFAULT NOW()
);

-- Dry-run posts (for testing/preview)
CREATE TABLE dry_run_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID REFERENCES generated_content(id),
  platform TEXT NOT NULL,
  account_name TEXT NOT NULL,
  preview_data JSONB, -- Full post preview
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_trending_topics_source ON trending_topics(source);
CREATE INDEX idx_trending_topics_sentiment ON trending_topics(sentiment_bias);
CREATE INDEX idx_trending_topics_fetched_at ON trending_topics(fetched_at DESC);
CREATE INDEX idx_facebook_pages_status ON facebook_pages(status);
CREATE INDEX idx_facebook_tokens_expires ON facebook_tokens(expires_at);
CREATE INDEX idx_posts_status ON posts(status);
CREATE INDEX idx_posts_platform ON posts(platform);
CREATE INDEX idx_posts_account_id ON posts(account_id);
CREATE INDEX idx_clicks_post_id ON clicks(post_id);
CREATE INDEX idx_clicks_clicked_at ON clicks(clicked_at DESC);
CREATE INDEX idx_clicks_utm_source ON clicks(utm_source);
CREATE INDEX idx_donations_stripe_session ON donations(stripe_session_id);
```

Apply migration:

```bash
supabase db push
supabase gen types typescript --linked > supabase/types.ts
```

### Step 1.3: Configuration Constants

**File:** `src/config/constants.ts`

```typescript
export const CONFIG = {
  POSTING: {
    frequency: '0 */6 * * *', // Every 6 hours (Netlify Scheduled Functions)
    batchSize: 5,
    platforms: ['facebook'] as const, // Start with Facebook (free), add X later ($200/month)
  },
  CONTENT: {
    sentimentSplit: 0.5, // 50/50 left/right
    topicsToAvoid: [] as string[], // Admin-configurable blacklist
    minEngagementScore: 1000,
  },
  AI: {
    // Multi-model support with weighted selection for A/B testing
    models: [
      {
        provider: 'anthropic',
        model: 'claude-3-7-sonnet-20250219',
        weight: 0.6,
      },
      { provider: 'openai', model: 'gpt-4-turbo', weight: 0.3 },
      { provider: 'google', model: 'gemini-2.0-flash', weight: 0.1 },
    ],
    // Prompt variants for A/B testing
    prompts: {
      provocative: {
        template:
          'Create a clickbait headline about "{topic}" from a {sentiment}-leaning perspective. Make it emotionally provocative and designed to confirm biases. Maximum 15 words.',
        weight: 0.7,
      },
      factual: {
        template:
          'Create a factual but attention-grabbing headline about "{topic}" from a {sentiment}-leaning perspective. Maximum 15 words.',
        weight: 0.3,
      },
    },
    temperature: 0.8,
    maxTokens: 500,
    imageProvider: 'replicate', // Download and store in Supabase Storage
  },
  TRENDING: {
    // Multi-source trending detection
    sources: [
      { name: 'google-trends', enabled: true, weight: 0.4 },
      { name: 'reddit', enabled: true, weight: 0.3 },
      { name: 'newsapi', enabled: true, weight: 0.3 },
      // { name: 'x', enabled: false, weight: 0.5 }, // Enable if read access is free
    ],
    refreshInterval: 3600, // Refresh trending topics every hour
    partisanDetection: true, // Tag topics by sentiment bias
  },
  DRY_RUN: {
    enabled: true, // Set to false for production posting
    displayInDashboard: true,
    logToFile: false,
  },
  RATE_LIMITS: {
    facebook: {
      postsPerHour: 200, // Per page, unofficial limit
      postsPerDay: 1000,
    },
  },
  ANALYTICS: {
    trackClicks: true,
    trackShares: true,
    trackDonations: true,
    trackScrollDepth: true,
    trackTimeOnPage: true,
  },
  STRIPE: {
    donationAmounts: [5, 25, 50, 100],
    currency: 'usd',
  },
  MONITORING: {
    tokenExpiryWarningDays: 7, // Alert when tokens expire in <7 days
    costThresholds: {
      daily: 50, // Alert if daily costs exceed $50
      monthly: 500, // Alert if monthly costs exceed $500
    },
  },
} as const;
```

### Step 1.4: Dependency Injection Container

**File:** `src/lib/di-container.ts`

```typescript
import 'reflect-metadata';
import { container } from 'tsyringe';

// Import interfaces and implementations as they're created
// This file will grow as we add services

export { container };
```

### Step 1.5: Supabase Client

**File:** `src/lib/supabase.ts`

```typescript
import { createClient } from '@supabase/supabase-js';
import { Database } from '@/supabase/types';

export const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export const supabaseAdmin = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);
```

### Step 1.6: Dynamic Landing Page

**File:** `src/app/[slug]/page.tsx`

```typescript
import { supabase } from '@/lib/supabase';
import { notFound } from 'next/navigation';

export default async function RevealPage({ params }: { params: { slug: string } }) {
  // Fetch content by slug - only show published content
  const { data: content } = await supabase
    .from('generated_content')
    .select('*, trending_topics(*)')
    .eq('slug', params.slug)
    .eq('status', 'published')
    .single();

  if (!content) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-gray-50">
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-red-500 to-blue-500 text-white py-20">
        <div className="container mx-auto px-4 text-center">
          <h1 className="text-5xl font-bold mb-4">
            You Just Clicked on Fake News
          </h1>
          <p className="text-xl">Here's why that matters.</p>
        </div>
      </section>

      {/* The Headline */}
      <section className="container mx-auto px-4 py-12">
        <h2 className="text-3xl font-bold mb-4">The Headline You Clicked:</h2>
        <div className="bg-white p-6 rounded-lg shadow-lg border-4 border-red-500">
          <p className="text-2xl font-bold">{content.headline}</p>
        </div>
      </section>

      {/* AI-generated image */}
      {content.image_url && (
        <section className="container mx-auto px-4 py-8">
          <img
            src={content.image_url}
            alt={content.headline}
            className="w-full max-w-2xl mx-auto rounded-lg shadow-lg"
          />
        </section>
      )}

      {/* The Truth */}
      <section className="container mx-auto px-4 py-12">
        <h2 className="text-3xl font-bold mb-4">The Truth:</h2>
        <div className="bg-white p-6 rounded-lg shadow-lg">
          <p className="text-lg whitespace-pre-line">{content.explainer_text}</p>
        </div>
      </section>

      {/* Manipulation Tactics */}
      {content.manipulation_tactics && content.manipulation_tactics.length > 0 && (
        <section className="container mx-auto px-4 py-12">
          <h2 className="text-3xl font-bold mb-4">The Tactics Used:</h2>
          <ul className="space-y-4">
            {content.manipulation_tactics.map((tactic: string, idx: number) => (
              <li key={idx} className="bg-white p-4 rounded-lg shadow">
                <p className="text-gray-800">{tactic}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Sources */}
      {content.sources && Array.isArray(content.sources) && content.sources.length > 0 && (
        <section className="container mx-auto px-4 py-12">
          <h2 className="text-3xl font-bold mb-4">Sources:</h2>
          <ul className="space-y-2">
            {content.sources.map((source: any, idx: number) => (
              <li key={idx} className="bg-white p-4 rounded-lg shadow">
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline font-medium"
                >
                  {source.title}
                </a>
                <span className="ml-2 text-sm text-gray-500">
                  ({source.credibility})
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Share CTA */}
      <section className="container mx-auto px-4 py-12 text-center">
        <h2 className="text-3xl font-bold mb-4">Help Others See Through the Noise</h2>
        <button className="bg-blue-600 text-white px-8 py-3 rounded-lg text-lg font-bold hover:bg-blue-700">
          Share This
        </button>
      </section>
    </main>
  );
}
```

**Key Features:**

- ✅ Dynamic route using `[slug]` - no code push needed for new pages
- ✅ Only shows `status='published'` content
- ✅ Automatically creates landing page when row inserted in database
- ✅ Shows AI-generated manipulation tactics and sources
- ✅ URL looks authentic: `/you-wont-believe-what-biden-just-banned`

### Step 1.7: Admin Dashboard with Review Queue

**File:** `src/app/(admin)/dashboard/page.tsx`

```typescript
import { supabaseAdmin } from '@/lib/supabase';
import Link from 'next/link';

export default async function DashboardPage() {
  // Fetch pending content for review
  const { data: pendingContent } = await supabaseAdmin
    .from('generated_content')
    .select('*, trending_topics(*)')
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  return (
    <main className="min-h-screen bg-gray-100 p-8">
      <h1 className="text-4xl font-bold mb-8">Letdown Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Metrics Cards (placeholders) */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-sm font-semibold text-gray-600">Total Clicks</h3>
          <p className="text-3xl font-bold">0</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-sm font-semibold text-gray-600">Total Posts</h3>
          <p className="text-3xl font-bold">0</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-sm font-semibold text-gray-600">Pending Review</h3>
          <p className="text-3xl font-bold text-orange-600">{pendingContent?.length || 0}</p>
        </div>
      </div>

      {/* Review Queue */}
      <div className="mt-8 bg-white p-6 rounded-lg shadow">
        <h2 className="text-2xl font-bold mb-4">Review Queue</h2>
        {pendingContent && pendingContent.length > 0 ? (
          <div className="space-y-6">
            {pendingContent.map((content) => (
              <div key={content.id} className="border rounded-lg p-6">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-xl font-bold mb-2">{content.headline}</h3>
                    <p className="text-sm text-gray-600">
                      Topic: {content.trending_topics?.topic} | Sentiment: {content.sentiment}
                    </p>
                    <p className="text-sm text-gray-600">
                      Slug: /{content.slug}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/dashboard/review/${content.id}`}
                      className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
                    >
                      Review
                    </Link>
                  </div>
                </div>
                {content.image_url && (
                  <img
                    src={content.image_url}
                    alt={content.headline}
                    className="w-full max-w-md rounded mb-4"
                  />
                )}
                <p className="text-gray-700 mb-4">{content.explainer_text?.substring(0, 200)}...</p>
                {content.manipulation_tactics && (
                  <div className="text-sm text-gray-600">
                    <strong>Tactics:</strong> {content.manipulation_tactics.join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-600">No content pending review.</p>
        )}
      </div>
    </main>
  );
}
```

**New Review Detail Page:** `src/app/(admin)/dashboard/review/[contentId]/page.tsx`

```typescript
import { supabaseAdmin } from '@/lib/supabase';
import { notFound, redirect } from 'next/navigation';
import { ApproveRejectButtons } from './ApproveRejectButtons';

export default async function ReviewContentPage({ params }: { params: { contentId: string } }) {
  const { data: content } = await supabaseAdmin
    .from('generated_content')
    .select('*, trending_topics(*)')
    .eq('id', params.contentId)
    .single();

  if (!content) notFound();

  return (
    <main className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Review Content</h1>

        {/* Preview of landing page */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-2xl font-bold mb-4">Headline</h2>
          <p className="text-xl border-4 border-red-500 p-4 rounded">{content.headline}</p>
        </div>

        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-2xl font-bold mb-4">Image</h2>
          {content.image_url && (
            <img src={content.image_url} alt={content.headline} className="w-full rounded" />
          )}
        </div>

        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-2xl font-bold mb-4">Educational Content</h2>
          <p className="whitespace-pre-line">{content.explainer_text}</p>
        </div>

        {content.manipulation_tactics && (
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <h2 className="text-2xl font-bold mb-4">Manipulation Tactics</h2>
            <ul className="list-disc pl-5 space-y-2">
              {content.manipulation_tactics.map((tactic: string, idx: number) => (
                <li key={idx}>{tactic}</li>
              ))}
            </ul>
          </div>
        )}

        {content.sources && (
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <h2 className="text-2xl font-bold mb-4">Sources</h2>
            <ul className="space-y-2">
              {content.sources.map((source: any, idx: number) => (
                <li key={idx}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:underline"
                  >
                    {source.title}
                  </a>
                  <span className="ml-2 text-sm text-gray-500">({source.credibility})</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-2xl font-bold mb-4">Metadata</h2>
          <dl className="grid grid-cols-2 gap-4">
            <div>
              <dt className="font-semibold">Topic:</dt>
              <dd>{content.trending_topics?.topic}</dd>
            </div>
            <div>
              <dt className="font-semibold">Sentiment:</dt>
              <dd>{content.sentiment}</dd>
            </div>
            <div>
              <dt className="font-semibold">Slug:</dt>
              <dd>/{content.slug}</dd>
            </div>
            <div>
              <dt className="font-semibold">AI Model:</dt>
              <dd>{content.ai_model}</dd>
            </div>
          </dl>
        </div>

        <ApproveRejectButtons contentId={content.id} />
      </div>
    </main>
  );
}
```

**Client Component for Actions:** `src/app/(admin)/dashboard/review/[contentId]/ApproveRejectButtons.tsx`

```typescript
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function ApproveRejectButtons({ contentId }: { contentId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleApprove = async () => {
    setLoading(true);
    await fetch('/api/content/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentId }),
    });
    router.push('/dashboard');
    router.refresh();
  };

  const handleReject = async () => {
    setLoading(true);
    await fetch('/api/content/reject', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentId }),
    });
    router.push('/dashboard');
    router.refresh();
  };

  return (
    <div className="flex gap-4">
      <button
        onClick={handleApprove}
        disabled={loading}
        className="flex-1 bg-green-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-green-700 disabled:opacity-50"
      >
        Approve & Queue for Posting
      </button>
      <button
        onClick={handleReject}
        disabled={loading}
        className="flex-1 bg-red-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-red-700 disabled:opacity-50"
      >
        Reject
      </button>
    </div>
  );
}
```

### Step 1.8: Content Approval API Routes

**File:** `src/app/api/content/approve/route.ts`

```typescript
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { contentId } = await request.json();

    const { data, error } = await supabaseAdmin
      .from('generated_content')
      .update({
        status: 'approved',
        reviewed_at: new Date().toISOString(),
        reviewed_by: 'admin', // TODO: Get from auth session
      })
      .eq('id', contentId)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, content: data });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
```

**File:** `src/app/api/content/reject/route.ts`

```typescript
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { contentId } = await request.json();

    const { data, error } = await supabaseAdmin
      .from('generated_content')
      .update({
        status: 'rejected',
        reviewed_at: new Date().toISOString(),
        reviewed_by: 'admin', // TODO: Get from auth session
      })
      .eq('id', contentId)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, content: data });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
```

**Deliverables:**

- ✅ TypeScript types defined
- ✅ Database schema created and applied
- ✅ Configuration constants set up
- ✅ DI container initialized
- ✅ Dynamic landing page with [slug] routes
- ✅ Admin dashboard with review queue
- ✅ Content approval/rejection API routes

---

## Phase 2: AI Integration

**Goal:** Integrate Vercel AI SDK for text generation and Replicate for image generation.

### Step 2.1: Service Interfaces

**File:** `src/services/interfaces/IContentGenerator.ts`

```typescript
export interface IContentGenerator {
  generateHeadline(topic: string, sentiment: 'left' | 'right'): Promise<string>;
  generateExplainer(topic: string): Promise<string>;
}
```

**File:** `src/services/interfaces/IImageGenerator.ts`

```typescript
export interface IImageGenerator {
  generateImage(prompt: string): Promise<string>;
}
```

### Step 2.2: Vercel AI Content Generator with Structured Outputs

**File:** `src/services/content/VercelAIContentGenerator.ts`

```typescript
import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';
import { IContentGenerator } from '../interfaces/IContentGenerator';
import { injectable } from 'tsyringe';

// Zod schema for structured AI output
const contentSchema = z.object({
  headline: z
    .string()
    .describe('Provocative clickbait headline (max 15 words)'),
  slug: z
    .string()
    .describe(
      'URL-safe slug (e.g., "you-wont-believe-what-biden-just-banned")'
    ),
  explainer_text: z
    .string()
    .describe('Balanced, factual explanation (200-300 words)'),
  manipulation_tactics: z
    .array(z.string())
    .describe('List of manipulation tactics this headline uses'),
  sources: z
    .array(
      z.object({
        title: z.string(),
        url: z.string().url(),
        credibility: z.enum(['high', 'medium', 'low']),
      })
    )
    .describe('Relevant fact-checking sources'),
  image_prompt: z
    .string()
    .describe('DALL-E/Replicate prompt for accompanying image'),
});

@injectable()
export class VercelAIContentGenerator implements IContentGenerator {
  async generateContent(
    topic: string,
    sentiment: 'left' | 'right' | 'neutral'
  ) {
    const prompt = `You are creating educational content to teach media literacy.

Topic: "${topic}"
Perspective: ${sentiment}-leaning

Create a clickbait headline that mimics real fake news, then provide:
1. A factual, balanced explanation of the truth
2. The manipulation tactics the headline uses
3. Credible fact-checking sources
4. An image prompt for visual content

The headline should be provocative enough to get clicks, but the educational content must be 100% factual.`;

    const { object } = await generateObject({
      model: anthropic('claude-3-7-sonnet-20250219'),
      schema: contentSchema,
      prompt,
      temperature: 0.8,
    });

    return object;
  }

  // Legacy methods for backward compatibility
  async generateHeadline(
    topic: string,
    sentiment: 'left' | 'right'
  ): Promise<string> {
    const content = await this.generateContent(topic, sentiment);
    return content.headline;
  }

  async generateExplainer(topic: string): Promise<string> {
    const content = await this.generateContent(topic, 'neutral');
    return content.explainer_text;
  }
}
```

**Key Benefits:**

- ✅ Single API call gets ALL content (headline, slug, explainer, tactics, sources, image prompt)
- ✅ Type-safe with Zod schema validation
- ✅ AI automatically generates URL-safe slugs
- ✅ Structured data ready to insert directly into database
- ✅ No parsing or post-processing needed

### Step 2.3: Replicate Image Generator

**File:** `src/services/images/ReplicateImageGenerator.ts`

```typescript
import Replicate from 'replicate';
import { IImageGenerator } from '../interfaces/IImageGenerator';
import { injectable } from 'tsyringe';

@injectable()
export class ReplicateImageGenerator implements IImageGenerator {
  private replicate: Replicate;

  constructor() {
    this.replicate = new Replicate({
      auth: process.env.REPLICATE_API_KEY!,
    });
  }

  async generateImage(prompt: string): Promise<string> {
    const output = await this.replicate.run(
      'black-forest-labs/flux-schnell' as any,
      {
        input: {
          prompt,
          num_outputs: 1,
        },
      }
    );

    // Output is array of image URLs
    return Array.isArray(output) ? output[0] : output;
  }
}
```

### Step 2.4: Register Services in DI Container

**File:** `src/lib/di-container.ts` (update)

```typescript
import 'reflect-metadata';
import { container } from 'tsyringe';
import { IContentGenerator } from '@/services/interfaces/IContentGenerator';
import { IImageGenerator } from '@/services/interfaces/IImageGenerator';
import { VercelAIContentGenerator } from '@/services/content/VercelAIContentGenerator';
import { ReplicateImageGenerator } from '@/services/images/ReplicateImageGenerator';

// Register services
container.register<IContentGenerator>('IContentGenerator', {
  useClass: VercelAIContentGenerator,
});

container.register<IImageGenerator>('IImageGenerator', {
  useClass: ReplicateImageGenerator,
});

export { container };
```

### Step 2.5: Content Generation API Route with Human Review

**File:** `src/app/api/content/generate/route.ts`

```typescript
import { container } from '@/lib/di-container';
import { IContentGenerator } from '@/services/interfaces/IContentGenerator';
import { IImageGenerator } from '@/services/interfaces/IImageGenerator';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { topicId, topic, sentiment } = await request.json();

    const contentGen =
      container.resolve<IContentGenerator>('IContentGenerator');
    const imageGen = container.resolve<IImageGenerator>('IImageGenerator');

    // Generate ALL content in one AI call (structured output)
    const content = await contentGen.generateContent(topic, sentiment);

    // Generate image using AI-provided prompt
    const replicateUrl = await imageGen.generateImage(content.image_prompt);

    // TODO: Download image and upload to Supabase Storage for permanence
    // For now, just use Replicate URL

    // Store in database with status='pending' (requires human review)
    const { data, error } = await supabaseAdmin
      .from('generated_content')
      .insert({
        topic_id: topicId,
        headline: content.headline,
        slug: content.slug,
        image_url: replicateUrl, // TODO: Replace with Supabase Storage URL
        replicate_url: replicateUrl,
        sentiment,
        explainer_text: content.explainer_text,
        manipulation_tactics: content.manipulation_tactics,
        sources: content.sources,
        status: 'pending', // Human must review before publishing
        ai_model: 'claude-3-7-sonnet-20250219',
        ai_provider: 'anthropic',
        ai_temperature: 0.8,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, content: data });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
```

**Human Review Workflow:**

1. AI generates content → `status='pending'`
2. Admin reviews in dashboard → approves or rejects
3. Approved content → `status='approved'`
4. Post goes live on social media → `status='published'` (landing page becomes accessible)
5. Rejected content → `status='rejected'` (never shown)

### Step 2.6: Test Content Generation

Create a simple test page to verify AI integration:

**File:** `src/app/(admin)/test-ai/page.tsx`

```typescript
'use client';

import { useState } from 'react';

export default function TestAIPage() {
  const [topic, setTopic] = useState('');
  const [sentiment, setSentiment] = useState<'left' | 'right'>('left');
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const handleGenerate = async () => {
    setLoading(true);
    const response = await fetch('/api/content/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, sentiment }),
    });
    const data = await response.json();
    setResult(data);
    setLoading(false);
  };

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold mb-4">Test AI Generation</h1>
      <div className="space-y-4">
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Enter topic..."
          className="w-full p-2 border rounded"
        />
        <select
          value={sentiment}
          onChange={(e) => setSentiment(e.target.value as 'left' | 'right')}
          className="p-2 border rounded"
        >
          <option value="left">Left</option>
          <option value="right">Right</option>
        </select>
        <button
          onClick={handleGenerate}
          disabled={loading}
          className="bg-blue-600 text-white px-4 py-2 rounded"
        >
          {loading ? 'Generating...' : 'Generate'}
        </button>
      </div>
      {result && (
        <div className="mt-8 bg-white p-6 rounded shadow">
          <pre>{JSON.stringify(result, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
```

**Deliverables:**

- ✅ Content generator service (Vercel AI SDK)
- ✅ Image generator service (Replicate)
- ✅ Services registered in DI container
- ✅ API route for content generation
- ✅ Test page to verify AI integration

---

## Phase 3: Social Media (Facebook First)

**Goal:** Implement Facebook posting with account rotation. Architecture designed for easy addition of X, Instagram, and other platforms later.

**Why Facebook First:**

- Free API (X costs $200/month minimum)
- Same Graph API works for Instagram and Threads
- Only requires business verification + app review (no ongoing costs)

### Step 3.1: Social Media Service Interfaces

**File:** `src/services/interfaces/ISocialMediaPoster.ts`

```typescript
export interface PostContent {
  headline: string;
  imageUrl: string;
  revealUrl: string;
}

export interface PostResult {
  success: boolean;
  postUrl?: string;
  error?: string;
}

export interface ISocialMediaPoster {
  post(content: PostContent): Promise<PostResult>;
  getPlatform():
    | 'facebook'
    | 'x'
    | 'instagram'
    | 'threads'
    | 'linkedin'
    | 'bluesky';
}
```

**Key Design Decisions:**

- Single interface for ALL platforms (extensibility)
- Platform-agnostic `PostContent` type
- Each implementation handles platform-specific auth and formatting
- `getPlatform()` returns platform identifier for logging/routing

### Step 3.2: X (Twitter) Poster

**File:** `src/services/social/XPoster.ts`

```typescript
import {
  ISocialMediaPoster,
  PostResult,
} from '../interfaces/ISocialMediaPoster';
import { injectable } from 'tsyringe';

@injectable()
export class XPoster implements ISocialMediaPoster {
  private apiKey: string;
  private apiSecret: string;
  private bearerToken: string;

  constructor() {
    this.apiKey = process.env.X_API_KEY!;
    this.apiSecret = process.env.X_API_SECRET!;
    this.bearerToken = process.env.X_BEARER_TOKEN!;
  }

  getPlatform(): 'x' {
    return 'x';
  }

  async post(content: {
    headline: string;
    imageUrl: string;
    revealUrl: string;
  }): Promise<PostResult> {
    try {
      // Note: This is a simplified example
      // Real implementation requires OAuth 2.0 flow
      const response = await fetch('https://api.x.com/2/tweets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.bearerToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: `${content.headline}\n\n${content.revealUrl}`,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Failed to post to X');
      }

      const data = await response.json();
      const postUrl = `https://x.com/user/status/${data.data.id}`;

      return { success: true, postUrl };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }
}
```

### Step 3.3: Facebook Poster

**File:** `src/services/social/FacebookPoster.ts`

```typescript
import {
  ISocialMediaPoster,
  PostResult,
} from '../interfaces/ISocialMediaPoster';
import { injectable } from 'tsyringe';

@injectable()
export class FacebookPoster implements ISocialMediaPoster {
  private appId: string;
  private appSecret: string;
  private pageAccessToken: string;

  constructor() {
    this.appId = process.env.FACEBOOK_APP_ID!;
    this.appSecret = process.env.FACEBOOK_APP_SECRET!;
    this.pageAccessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN!;
  }

  getPlatform(): 'facebook' {
    return 'facebook';
  }

  async post(content: {
    headline: string;
    imageUrl: string;
    revealUrl: string;
  }): Promise<PostResult> {
    try {
      // Post to Facebook Page using Graph API v22.0
      const response = await fetch(
        `https://graph.facebook.com/v22.0/{page-id}/feed`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: content.headline,
            link: content.revealUrl,
            access_token: this.pageAccessToken,
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'Failed to post to Facebook');
      }

      const data = await response.json();
      const postUrl = `https://facebook.com/${data.id}`;

      return { success: true, postUrl };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }
}
```

### Step 3.4: Account Rotation Service

**File:** `src/services/social/AccountRotationService.ts`

```typescript
import { CONFIG } from '@/config/constants';
import { injectable } from 'tsyringe';

@injectable()
export class AccountRotationService {
  private currentXIndex = 0;
  private currentFacebookIndex = 0;

  getNextXAccount(): string {
    const account = CONFIG.ACCOUNTS.x[this.currentXIndex];
    this.currentXIndex = (this.currentXIndex + 1) % CONFIG.ACCOUNTS.x.length;
    return account;
  }

  getNextFacebookAccount(): string {
    const account = CONFIG.ACCOUNTS.facebook[this.currentFacebookIndex];
    this.currentFacebookIndex =
      (this.currentFacebookIndex + 1) % CONFIG.ACCOUNTS.facebook.length;
    return account;
  }
}
```

### Step 3.5: Register Social Services

**File:** `src/lib/di-container.ts` (update)

```typescript
// ... previous imports
import { ISocialMediaPoster } from '@/services/interfaces/ISocialMediaPoster';
import { XPoster } from '@/services/social/XPoster';
import { FacebookPoster } from '@/services/social/FacebookPoster';
import { AccountRotationService } from '@/services/social/AccountRotationService';

// Register social media posters
container.register<ISocialMediaPoster>('XPoster', {
  useClass: XPoster,
});

container.register<ISocialMediaPoster>('FacebookPoster', {
  useClass: FacebookPoster,
});

container.registerSingleton<AccountRotationService>(AccountRotationService);
```

### Step 3.6: Social Posting API Route

**File:** `src/app/api/social/post/route.ts`

```typescript
import { container } from '@/lib/di-container';
import { ISocialMediaPoster } from '@/services/interfaces/ISocialMediaPoster';
import { AccountRotationService } from '@/services/social/AccountRotationService';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { contentId, platform } = await request.json();

    // Get content from database
    const { data: content } = await supabaseAdmin
      .from('generated_content')
      .select('*')
      .eq('id', contentId)
      .single();

    if (!content) {
      return NextResponse.json({ error: 'Content not found' }, { status: 404 });
    }

    // Get appropriate poster
    const poster = container.resolve<ISocialMediaPoster>(
      platform === 'x' ? 'XPoster' : 'FacebookPoster'
    );

    // Get account rotation service
    const rotationService = container.resolve<AccountRotationService>(
      AccountRotationService
    );
    const accountName =
      platform === 'x'
        ? rotationService.getNextXAccount()
        : rotationService.getNextFacebookAccount();

    // Create reveal URL
    const revealUrl = `${process.env.NEXT_PUBLIC_URL}/reveal/${contentId}`;

    // Post to platform
    const result = await poster.post({
      headline: content.headline,
      imageUrl: content.image_url,
      revealUrl,
    });

    // Store post in database
    const { data: post } = await supabaseAdmin
      .from('posts')
      .insert({
        content_id: contentId,
        platform,
        account_name: accountName,
        post_url: result.postUrl,
        status: result.success ? 'posted' : 'failed',
        posted_at: result.success ? new Date().toISOString() : null,
      })
      .select()
      .single();

    return NextResponse.json({ success: true, post });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
```

**Deliverables:**

- ✅ X (Twitter) posting service
- ✅ Facebook posting service
- ✅ Account rotation service
- ✅ Social posting API route
- ✅ Services registered in DI container

---

## Phase 4: Trending & Automation

**Goal:** Implement trending topic fetching and full automation pipeline.

### Step 4.1: Trending Service Interface

**File:** `src/services/interfaces/ITrendingService.ts`

```typescript
import { TrendingTopic } from '@/types/trending';

export interface ITrendingService {
  fetchTrending(): Promise<TrendingTopic[]>;
  getPlatform(): 'x' | 'facebook';
}
```

### Step 4.2: X Trending Service

**File:** `src/services/trending/XTrendingService.ts`

```typescript
import { ITrendingService } from '../interfaces/ITrendingService';
import { TrendingTopic } from '@/types/trending';
import { injectable } from 'tsyringe';

@injectable()
export class XTrendingService implements ITrendingService {
  private bearerToken: string;

  constructor() {
    this.bearerToken = process.env.X_BEARER_TOKEN!;
  }

  getPlatform(): 'x' {
    return 'x';
  }

  async fetchTrending(): Promise<TrendingTopic[]> {
    try {
      // Fetch trending topics from X API
      const response = await fetch(
        'https://api.x.com/2/trends/place.json?id=1', // 1 = worldwide
        {
          headers: {
            Authorization: `Bearer ${this.bearerToken}`,
          },
        }
      );

      if (!response.ok) throw new Error('Failed to fetch trending topics');

      const data = await response.json();

      return data[0].trends.map((trend: any) => ({
        id: crypto.randomUUID(),
        topic: trend.name,
        platform: 'x' as const,
        sentimentScore: 0, // Calculate separately
        engagementScore: trend.tweet_volume || 0,
        fetchedAt: new Date(),
      }));
    } catch (error: any) {
      console.error('Error fetching X trends:', error);
      return [];
    }
  }
}
```

### Step 4.3: Topic Scoring Service

**File:** `src/services/trending/TopicScoringService.ts`

```typescript
import { TrendingTopic } from '@/types/trending';
import { CONFIG } from '@/config/constants';
import { injectable } from 'tsyringe';

@injectable()
export class TopicScoringService {
  scoreTopics(topics: TrendingTopic[]): TrendingTopic[] {
    return topics
      .filter(topic => !this.isBlacklisted(topic.topic))
      .filter(
        topic => topic.engagementScore >= CONFIG.CONTENT.minEngagementScore
      )
      .sort((a, b) => b.engagementScore - a.engagementScore);
  }

  private isBlacklisted(topic: string): boolean {
    return CONFIG.CONTENT.topicsToAvoid.some(avoided =>
      topic.toLowerCase().includes(avoided.toLowerCase())
    );
  }
}
```

### Step 4.4: Main Automation Workflow

**File:** `src/app/api/cron/generate-and-post/route.ts`

```typescript
import { container } from '@/lib/di-container';
import { ITrendingService } from '@/services/interfaces/ITrendingService';
import { IContentGenerator } from '@/services/interfaces/IContentGenerator';
import { IImageGenerator } from '@/services/interfaces/IImageGenerator';
import { ISocialMediaPoster } from '@/services/interfaces/ISocialMediaPoster';
import { TopicScoringService } from '@/services/trending/TopicScoringService';
import { AccountRotationService } from '@/services/social/AccountRotationService';
import { supabaseAdmin } from '@/lib/supabase';
import { CONFIG } from '@/config/constants';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    // Verify cron secret
    const authHeader = request.headers.get('authorization');
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const xTrending = container.resolve<ITrendingService>('XTrendingService');
    const scoringService =
      container.resolve<TopicScoringService>(TopicScoringService);
    const contentGen =
      container.resolve<IContentGenerator>('IContentGenerator');
    const imageGen = container.resolve<IImageGenerator>('IImageGenerator');

    // 1. Fetch and score trending topics
    const rawTopics = await xTrending.fetchTrending();
    const scoredTopics = scoringService.scoreTopics(rawTopics);
    const topTopics = scoredTopics.slice(0, CONFIG.POSTING.batchSize);

    // 2. Generate content for each topic
    for (const topic of topTopics) {
      // Store topic in database
      const { data: storedTopic } = await supabaseAdmin
        .from('trending_topics')
        .insert({
          topic: topic.topic,
          platform: topic.platform,
          sentiment_score: topic.sentimentScore,
          engagement_score: topic.engagementScore,
        })
        .select()
        .single();

      if (!storedTopic) continue;

      // Determine sentiment (50/50 split)
      const sentiment =
        Math.random() < CONFIG.CONTENT.sentimentSplit ? 'left' : 'right';

      // Generate headline
      const headline = await contentGen.generateHeadline(
        topic.topic,
        sentiment
      );

      // Generate image
      const imagePrompt = `News article image for: ${headline}. Photorealistic, professional.`;
      const imageUrl = await imageGen.generateImage(imagePrompt);

      // Generate explainer
      const explainerText = await contentGen.generateExplainer(topic.topic);

      // Store generated content
      const { data: content } = await supabaseAdmin
        .from('generated_content')
        .insert({
          topic_id: storedTopic.id,
          headline,
          image_url: imageUrl,
          sentiment,
          explainer_text: explainerText,
        })
        .select()
        .single();

      if (!content) continue;

      // 3. Post to social media platforms
      for (const platform of CONFIG.POSTING.platforms) {
        const poster = container.resolve<ISocialMediaPoster>(
          platform === 'x' ? 'XPoster' : 'FacebookPoster'
        );

        const rotationService = container.resolve<AccountRotationService>(
          AccountRotationService
        );
        const accountName =
          platform === 'x'
            ? rotationService.getNextXAccount()
            : rotationService.getNextFacebookAccount();

        const revealUrl = `${process.env.NEXT_PUBLIC_URL}/reveal/${content.id}`;

        const result = await poster.post({
          headline: content.headline,
          imageUrl: content.image_url,
          revealUrl,
        });

        // Store post
        await supabaseAdmin.from('posts').insert({
          content_id: content.id,
          platform,
          account_name: accountName,
          post_url: result.postUrl,
          status: result.success ? 'posted' : 'failed',
          posted_at: result.success ? new Date().toISOString() : null,
        });
      }
    }

    return NextResponse.json({
      success: true,
      message: `Generated and posted ${topTopics.length} pieces of content`,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
```

### Step 4.5: Netlify Scheduled Functions Setup

**File:** `netlify/functions/scheduled-generate.mts`

```typescript
import { schedule } from '@netlify/functions';

export const handler = schedule('0 */6 * * *', async () => {
  try {
    const response = await fetch(
      `${process.env.URL}/api/cron/generate-and-post`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.CRON_SECRET}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const data = await response.json();
    console.log('Scheduled job result:', data);

    return {
      statusCode: response.ok ? 200 : 500,
      body: JSON.stringify(data),
    };
  } catch (error) {
    console.error('Scheduled job error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
});
```

**File:** `netlify.toml` (create in project root)

```toml
[build]
  command = "npm run build"
  publish = ".next"

[functions]
  directory = "netlify/functions"

[[plugins]]
  package = "@netlify/plugin-nextjs"
```

Install required dependency:

```bash
npm install @netlify/functions
```

**Deliverables:**

- ✅ Trending topic fetching service
- ✅ Topic scoring and filtering logic
- ✅ Full automation workflow (cron → webhook → generate → post)
- ✅ Supabase Cron configured

---

## Phase 5: Analytics & Donations

**Goal:** Build analytics tracking, dashboard visualizations, and Stripe integration.

### Step 5.1: Analytics Service

**File:** `src/services/interfaces/IAnalyticsService.ts`

```typescript
import { Click, Metrics } from '@/types/analytics';

export interface IAnalyticsService {
  trackClick(postId: string, metadata: Partial<Click>): Promise<void>;
  getMetrics(filters?: { startDate?: Date; endDate?: Date }): Promise<Metrics>;
}
```

**File:** `src/services/analytics/SupabaseAnalyticsService.ts`

```typescript
import { IAnalyticsService } from '../interfaces/IAnalyticsService';
import { Click, Metrics } from '@/types/analytics';
import { supabaseAdmin } from '@/lib/supabase';
import { injectable } from 'tsyringe';

@injectable()
export class SupabaseAnalyticsService implements IAnalyticsService {
  async trackClick(postId: string, metadata: Partial<Click>): Promise<void> {
    await supabaseAdmin.from('clicks').insert({
      post_id: postId,
      user_agent: metadata.userAgent || '',
      referrer: metadata.referrer,
      session_id: metadata.sessionId || crypto.randomUUID(),
    });
  }

  async getMetrics(filters?: {
    startDate?: Date;
    endDate?: Date;
  }): Promise<Metrics> {
    // Total clicks
    const { count: totalClicks } = await supabaseAdmin
      .from('clicks')
      .select('*', { count: 'exact', head: true });

    // Total posts
    const { count: totalPosts } = await supabaseAdmin
      .from('posts')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'posted');

    // Conversion rate (clicks with donations)
    const { count: totalDonations } = await supabaseAdmin
      .from('donations')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'completed');

    const conversionRate =
      totalClicks && totalDonations ? (totalDonations / totalClicks) * 100 : 0;

    // Top topics by clicks
    const { data: topTopicsData } = await supabaseAdmin
      .from('clicks')
      .select(
        'post_id, posts(generated_content(topic_id, trending_topics(topic)))'
      )
      .limit(10);

    // Aggregate by topic
    const topicCounts = new Map<string, number>();
    topTopicsData?.forEach(click => {
      const topic = (click as any).posts?.generated_content?.trending_topics
        ?.topic;
      if (topic) {
        topicCounts.set(topic, (topicCounts.get(topic) || 0) + 1);
      }
    });

    const topTopics = Array.from(topicCounts.entries())
      .map(([topic, clicks]) => ({ topic, clicks }))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 5);

    return {
      totalClicks: totalClicks || 0,
      totalPosts: totalPosts || 0,
      conversionRate,
      topTopics,
    };
  }
}
```

### Step 5.2: Click Tracking API

**File:** `src/app/api/analytics/track-click/route.ts`

```typescript
import { container } from '@/lib/di-container';
import { IAnalyticsService } from '@/services/interfaces/IAnalyticsService';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { postId } = await request.json();
    const userAgent = request.headers.get('user-agent') || '';
    const referrer = request.headers.get('referer') || '';

    const analyticsService =
      container.resolve<IAnalyticsService>('IAnalyticsService');

    await analyticsService.trackClick(postId, {
      userAgent,
      referrer,
      sessionId: crypto.randomUUID(),
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
```

### Step 5.3: Update Landing Page with Click Tracking

**File:** `src/app/(public)/reveal/[postId]/page.tsx` (add client component)

```typescript
'use client';

import { useEffect } from 'react';

export function ClickTracker({ postId }: { postId: string }) {
  useEffect(() => {
    fetch('/api/analytics/track-click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postId }),
    });
  }, [postId]);

  return null;
}
```

### Step 5.4: Stripe Donation Service

**File:** `src/services/interfaces/IPaymentService.ts`

```typescript
export interface CheckoutSession {
  sessionId: string;
  url: string;
}

export interface IPaymentService {
  createCheckout(amount: number, postId?: string): Promise<CheckoutSession>;
  handleWebhook(event: any): Promise<void>;
}
```

**File:** `src/services/payments/StripeDonationService.ts`

```typescript
import Stripe from 'stripe';
import {
  IPaymentService,
  CheckoutSession,
} from '../interfaces/IPaymentService';
import { supabaseAdmin } from '@/lib/supabase';
import { injectable } from 'tsyringe';

@injectable()
export class StripeDonationService implements IPaymentService {
  private stripe: Stripe;

  constructor() {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: '2024-12-18.acacia',
    });
  }

  async createCheckout(
    amount: number,
    postId?: string
  ): Promise<CheckoutSession> {
    const session = await this.stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: 'Support Letdown',
              description: 'Help us expose media manipulation',
            },
            unit_amount: amount * 100, // Convert to cents
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url: `${process.env.NEXT_PUBLIC_URL}/donate/success`,
      cancel_url: `${process.env.NEXT_PUBLIC_URL}/donate/cancel`,
      metadata: {
        postId: postId || '',
      },
    });

    // Store pending donation
    await supabaseAdmin.from('donations').insert({
      post_id: postId,
      amount: amount * 100,
      currency: 'usd',
      stripe_session_id: session.id,
      status: 'pending',
    });

    return {
      sessionId: session.id,
      url: session.url!,
    };
  }

  async handleWebhook(event: Stripe.Event): Promise<void> {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;

      await supabaseAdmin
        .from('donations')
        .update({
          status: 'completed',
          donor_email: session.customer_email,
        })
        .eq('stripe_session_id', session.id);
    }
  }
}
```

### Step 5.5: Donation API Routes

**File:** `src/app/api/donate/checkout/route.ts`

```typescript
import { container } from '@/lib/di-container';
import { IPaymentService } from '@/services/interfaces/IPaymentService';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { amount, postId } = await request.json();

    const paymentService =
      container.resolve<IPaymentService>('IPaymentService');
    const session = await paymentService.createCheckout(amount, postId);

    return NextResponse.json(session);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
```

**File:** `src/app/api/donate/webhook/route.ts`

```typescript
import { container } from '@/lib/di-container';
import { IPaymentService } from '@/services/interfaces/IPaymentService';
import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-12-18.acacia',
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const signature = request.headers.get('stripe-signature')!;

    const event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );

    const paymentService =
      container.resolve<IPaymentService>('IPaymentService');
    await paymentService.handleWebhook(event);

    return NextResponse.json({ received: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
```

### Step 5.6: Update Dashboard with Real Metrics

**File:** `src/app/(admin)/dashboard/page.tsx` (update with real data)

```typescript
import { container } from '@/lib/di-container';
import { IAnalyticsService } from '@/services/interfaces/IAnalyticsService';

export default async function DashboardPage() {
  const analyticsService = container.resolve<IAnalyticsService>('IAnalyticsService');
  const metrics = await analyticsService.getMetrics();

  return (
    <main className="min-h-screen bg-gray-100 p-8">
      <h1 className="text-4xl font-bold mb-8">Letdown Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-sm font-semibold text-gray-600">Total Clicks</h3>
          <p className="text-3xl font-bold">{metrics.totalClicks.toLocaleString()}</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-sm font-semibold text-gray-600">Total Posts</h3>
          <p className="text-3xl font-bold">{metrics.totalPosts.toLocaleString()}</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-sm font-semibold text-gray-600">Conversion Rate</h3>
          <p className="text-3xl font-bold">{metrics.conversionRate.toFixed(2)}%</p>
        </div>
      </div>

      <div className="mt-8 bg-white p-6 rounded-lg shadow">
        <h2 className="text-2xl font-bold mb-4">Top Topics</h2>
        <ul className="space-y-2">
          {metrics.topTopics.map(topic => (
            <li key={topic.topic} className="flex justify-between">
              <span>{topic.topic}</span>
              <span className="font-bold">{topic.clicks} clicks</span>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
```

### Step 5.7: Transparency Page

**File:** `src/app/(public)/transparency/page.tsx`

```typescript
import { supabaseAdmin } from '@/lib/supabase';

export default async function TransparencyPage() {
  // Get total donations
  const { data: donations } = await supabaseAdmin
    .from('donations')
    .select('amount, created_at')
    .eq('status', 'completed');

  const totalDonations = donations?.reduce((sum, d) => sum + d.amount, 0) || 0;

  // Calculate costs (simplified)
  const { count: totalPosts } = await supabaseAdmin
    .from('posts')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'posted');

  const estimatedCosts = {
    ai: (totalPosts || 0) * 9, // $0.09 per post
    api: (totalPosts || 0) * 2, // $0.02 per post
    hosting: 2000, // $20/month * ~100 days
    total: (totalPosts || 0) * 11 + 2000,
  };

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="container mx-auto max-w-4xl">
        <h1 className="text-4xl font-bold mb-8">Financial Transparency</h1>

        <div className="bg-white p-6 rounded-lg shadow mb-8">
          <h2 className="text-2xl font-bold mb-4">Total Donations Received</h2>
          <p className="text-4xl font-bold text-green-600">
            ${(totalDonations / 100).toLocaleString()}
          </p>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-2xl font-bold mb-4">How Funds Are Spent</h2>
          <ul className="space-y-4">
            <li className="flex justify-between">
              <span>AI Costs (text + images)</span>
              <span className="font-bold">${estimatedCosts.ai.toLocaleString()}</span>
            </li>
            <li className="flex justify-between">
              <span>Social Media API Fees</span>
              <span className="font-bold">${estimatedCosts.api.toLocaleString()}</span>
            </li>
            <li className="flex justify-between">
              <span>Infrastructure (hosting, database)</span>
              <span className="font-bold">${estimatedCosts.hosting.toLocaleString()}</span>
            </li>
            <li className="flex justify-between border-t pt-4">
              <span className="font-bold">Total Spent</span>
              <span className="font-bold">${estimatedCosts.total.toLocaleString()}</span>
            </li>
          </ul>
        </div>

        <div className="mt-8 bg-blue-50 p-6 rounded-lg">
          <h3 className="font-bold mb-2">Our Commitment</h3>
          <p className="text-gray-700">
            100% of donations go directly to operational costs. No salaries, no profits.
            This project is run entirely by volunteers committed to improving media literacy.
          </p>
        </div>
      </div>
    </main>
  );
}
```

**Deliverables:**

- ✅ Analytics service and tracking
- ✅ Click tracking on landing pages
- ✅ Dashboard with real-time metrics
- ✅ Stripe donation integration
- ✅ Donation API routes and webhook
- ✅ Transparency page

---

## Phase 6: Testing & Launch

**Goal:** Test all systems, optimize performance, and launch to production.

### Step 6.1: Testing Checklist

#### Unit Tests

```bash
# Run all tests
npm test

# Coverage report
npm run test:coverage
```

Key areas to test:

- [ ] Content generation (headlines, explainers, images)
- [ ] Social media posting (X, Facebook)
- [ ] Account rotation logic
- [ ] Topic scoring and filtering
- [ ] Analytics tracking
- [ ] Donation flow

#### Integration Tests

- [ ] Full workflow: trending → generate → post → track
- [ ] API routes with local Supabase
- [ ] DI container service resolution
- [ ] Webhook security (cron secret verification)

#### Manual Testing

- [ ] Create test social media accounts
- [ ] Generate and post test content
- [ ] Click tracking on landing pages
- [ ] Donation flow in Stripe test mode
- [ ] Dashboard metrics accuracy
- [ ] Mobile responsiveness

### Step 6.2: Performance Optimization

- [ ] Implement caching for trending topics (1 hour TTL)
- [ ] Optimize database queries with proper indexes
- [ ] Use Next.js Image component for generated images
- [ ] Enable Netlify Edge Functions where appropriate
- [ ] Set up CDN for static assets

### Step 6.3: Error Monitoring

Install and configure Sentry:

```bash
npm install @sentry/nextjs
```

**File:** `sentry.client.config.ts`

```typescript
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 1.0,
});
```

### Step 6.4: Production Environment Variables

Ensure all environment variables are set in Netlify:

- [ ] Supabase credentials
- [ ] AI API keys (Anthropic, Replicate)
- [ ] Social media credentials (X, Facebook)
- [ ] Stripe keys (live mode)
- [ ] Cron secret
- [ ] Sentry DSN

### Step 6.5: Deployment

```bash
# Deploy to Netlify
netlify deploy --prod

# Or link to Git for auto-deployment
netlify link

# Verify deployment
curl https://letdown.netlify.app/api/health

# Set up Stripe webhook in production
# Go to Stripe Dashboard > Webhooks
# Add endpoint: https://letdown.netlify.app/api/donate/webhook
```

### Step 6.6: Launch Checklist

Pre-launch:

- [ ] All tests passing
- [ ] Error monitoring active
- [ ] Analytics tracking verified
- [ ] Social media accounts ready
- [ ] Supabase Cron configured
- [ ] Stripe webhooks configured
- [ ] Legal disclaimer added
- [ ] Privacy policy published

Post-launch:

- [ ] Monitor first automated cycle
- [ ] Check click tracking accuracy
- [ ] Verify donation flow
- [ ] Monitor API costs
- [ ] Track account bans/restrictions
- [ ] Gather user feedback

### Step 6.7: Monitoring Dashboard

Create a simple health check page:

**File:** `src/app/api/health/route.ts`

```typescript
import { supabaseAdmin } from '@/lib/supabase';
import { NextResponse } from 'next/server';

export async function GET() {
  const checks = {
    database: false,
    ai: false,
    stripe: false,
  };

  try {
    // Database check
    const { error: dbError } = await supabaseAdmin
      .from('config')
      .select('*')
      .limit(1);
    checks.database = !dbError;

    // AI check (just verify env vars)
    checks.ai =
      !!process.env.ANTHROPIC_API_KEY && !!process.env.REPLICATE_API_KEY;

    // Stripe check
    checks.stripe = !!process.env.STRIPE_SECRET_KEY;

    const allHealthy = Object.values(checks).every(Boolean);

    return NextResponse.json(
      {
        status: allHealthy ? 'healthy' : 'degraded',
        checks,
        timestamp: new Date().toISOString(),
      },
      {
        status: allHealthy ? 200 : 503,
      }
    );
  } catch (error: any) {
    return NextResponse.json(
      {
        status: 'error',
        error: error.message,
      },
      {
        status: 500,
      }
    );
  }
}
```

**Deliverables:**

- ✅ Comprehensive testing completed
- ✅ Performance optimizations applied
- ✅ Error monitoring configured
- ✅ Production deployment successful
- ✅ All systems verified and healthy

---

## Post-Launch: Iteration & Scaling

### Week 1-2: Monitor & Optimize

- Track metrics daily
- Adjust CONFIG values based on performance
- Fix any bugs or issues
- Optimize based on real user behavior

### Week 3-4: Feature Enhancement

- Implement A/B testing framework
- Add more visualization to dashboard
- Improve landing page content based on feedback
- Expand to more social platforms

### Month 2-3: Scale

- Increase posting frequency
- Add multi-language support
- Partner with media literacy organizations
- Open-source toolkit for others

---

## Cost Projections

Based on 20 posts/day at $0.11 per post:

**Monthly Costs (Starting with Facebook only):**

- AI (text + images): ~$54
- Facebook API: $0 (free)
- Netlify hosting: $19 (pro tier)
- Supabase: $25 (pro tier)
- **Total: ~$98/month**

**With X (Twitter) added:**

- Add X API: $200/month (basic tier)
- **Total: ~$298/month**

**Break-even:** ~20 donations of $5/month (Facebook only) or ~60 donations (with X)

---

## Success Metrics

Track these KPIs:

1. **Reach**: Total clicks on educational pages
2. **Engagement**: Time spent on landing pages
3. **Impact**: Sharing rate of educational content
4. **Conversion**: Clicks → donations
5. **Efficiency**: Cost per educated user

Target goals:

- 1,000 clicks/week by month 1
- 10% sharing rate
- 2% donation conversion
- <$1 cost per educated user

---

## Conclusion

This implementation plan provides a complete roadmap from initial setup to production launch. Each phase builds on the previous one, with clear deliverables and verification steps.

The modular, DI-based architecture ensures that any component can be swapped or improved without affecting the rest of the system. This is critical for a project that must adapt to changing platform policies, API costs, and user behavior.

Remember: The goal is education, not manipulation. Every decision should serve the mission of helping people recognize and resist media manipulation tactics.

Good luck building Letdown! 🚀

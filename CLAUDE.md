# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Letdown** is a media literacy automation platform that uses social media's own manipulation tactics to teach people how to recognize fake news and partisan clickbait. The system posts provocative, partisan headlines on social platforms (Facebook, X) that lead to educational landing pages instead of confirmation bias content.

**Mission**: Non-partisan educational tool to expose manipulation tactics equally across the political spectrum.

## Tech Stack

- **Frontend**: Next.js 15 (App Router) with TypeScript, Tailwind CSS
- **AI Services**:
  - Vercel AI SDK (supports Anthropic Claude 3.7, OpenAI, Google Gemini 2.0, 300+ models via OpenRouter)
  - Replicate for image generation (~$0.08/image)
- **Database**: Supabase (Postgres)
- **Payments**: Stripe
- **Deployment**: Netlify (frontend), Supabase (backend automation)
- **Authentication**: Supabase Auth

## Architecture Principles

### 1. Dependency Injection Pattern

All services use TypeScript's `tsyringe` for DI. Services are registered in `src/lib/di-container.ts` and resolved via:

```typescript
const service = container.resolve<ServiceType>('ServiceName');
```

**Key benefit**: Swap implementations (AI providers, social platforms, payment processors) without touching business logic.

### 2. Interface-First Design

Every service implements an interface defined in `src/services/interfaces/`:

```typescript
// Interface in src/services/interfaces/IContentGenerator.ts
export interface IContentGenerator {
  generateContent(topic: string, sentiment: 'left' | 'right' | 'neutral'): Promise<GeneratedContent>;
}

// Implementation in src/services/content/VercelAIContentGenerator.ts
@injectable()
export class VercelAIContentGenerator implements IContentGenerator {
  async generateContent(...) { /* implementation */ }
}
```

### 3. Service Responsibilities

- **Trending Services**: Fetch topics from Reddit RSS, NewsAPI, etc.
- **Content Services**: Generate headlines, explainers, manipulation tactics using AI
- **Image Services**: Generate accompanying images via Replicate
- **Social Services**: Post to Facebook, X (Twitter), etc.
- **Facebook Services**: Automated page creation, customization, welcome posts
- **Analytics Services**: Track clicks, engagement, donations

## Core Workflows

### Content Generation Flow

1. Fetch trending topics → `src/services/trending/`
2. Score and filter topics → `TopicScoringService`
3. **Generate content with sentiment** → `VercelAIContentGenerator` (alternates left/right, no neutral)
   - Index % 2 == 0 → left-leaning content
   - Index % 2 == 1 → right-leaning content
4. Generate image → `ReplicateImageGenerator` or `WikimediaImageService`
5. Store as `status='pending'` → Human review in dashboard
6. Admin approves → `status='approved'`
7. **Automated posting with sentiment routing** → `pg_cron` triggers NextJS API route with jitter
8. Post to social media → `FacebookPoster` routes to matching sentiment page
   - Left content → `facebook_pages` where `sentiment_bias='left'`
   - Right content → `facebook_pages` where `sentiment_bias='right'`
9. Update to `status='published'` → Landing page becomes accessible at `/{slug}`

### Human Review Workflow

- AI-generated content goes to `/dashboard/review/{contentId}`
- Admin sees headline, image, explainer, manipulation tactics, sources
- Approve → queues for posting (`status='approved'`)
- Reject → marks as rejected (`status='rejected'`)
- Only `status='published'` content shows on public landing pages

### Facebook Page Automation

The system includes services for creating and managing Facebook pages at scale:

- `PageIdeaGenerator`: Generates page concepts matching the project's educational mission
  - **Single page generation**: Creates one page at a time with specified sentiment
  - **Pair generation**: Can also create matching left+right page pairs (for manual use)
  - Each page has `sentiment_bias` field ('left' or 'right') for targeted content routing
- `PageBalanceService`: Monitors and maintains balanced distribution of left/right pages
  - Queries database for current left/right counts
  - Determines which sentiment is underrepresented
  - Ensures ~50/50 balance over time
- `PageMetadataService`: Creates page metadata (name, description, category)
- `PageCustomizationService`: Sets up page appearance (cover, profile images)
- `WelcomePostService`: Creates initial educational posts
- `PageCreationOrchestrator`: Coordinates the entire page creation workflow

**Smart Page Creation with Auto-Balancing:**

The system automatically balances left/right pages instead of naively creating pairs:

1. **Balance Check**: Before creating a page, `PageBalanceService` checks current distribution
   - Example: 12 left pages, 3 right pages → 4:1 imbalance
2. **Smart Decision**: System creates whichever sentiment is underrepresented
   - If `left > right`: Create RIGHT page
   - If `right > left`: Create LEFT page
   - If perfectly balanced: Alternate based on total count (odd = right, even = left)
3. **Single Page Creation**: `/api/facebook/pages/create` creates ONE page per request
   - User clicks button → System checks balance → Creates needed sentiment
   - No manual sentiment selection needed
4. **Content Routing**: `FacebookPoster` routes content to pages matching its `sentiment_bias`
   - Left-sentiment content → pages with `sentiment_bias='left'`
   - Right-sentiment content → pages with `sentiment_bias='right'`
5. **Benefits**:
   - Maintains ~50/50 left/right page balance automatically
   - Better algorithmic performance (Facebook categorizes pages consistently)
   - Higher engagement (users see consistent messaging matching their worldview)
   - Stronger educational impact (bait-and-switch works better when users trust the source)
   - Maintains non-partisanship (still 50/50 left/right content, just to different audiences)

## Configuration

All operational settings in `src/config/constants.ts`:

- `POSTING`: Frequency, batch size, enabled platforms
- `CONTENT`: Sentiment split (50/50 left/right, no neutral), topics to avoid, engagement thresholds
- `AI`: Model weights for A/B testing, prompt variants, temperature
- `TRENDING`: Sources (Reddit, NewsAPI), subreddits, engagement thresholds
- `DRY_RUN`: Enable preview mode without posting
- `RATE_LIMITS`: Platform-specific posting limits
- `PAGE_CREATION`: Auto-balancing settings, balance threshold, alternation when balanced

## Database Schema

Key tables (see `supabase/migrations/` for details):

- `trending_topics`: Cached trending topics with source and sentiment
- `generated_content`: AI content with headline, slug, image_url, explainer_text, manipulation_tactics, sources, and review status
- `facebook_pages`: Managed Facebook pages with tokens, metadata, and `sentiment_bias` ('left'/'right') for targeted content routing
- `posts`: Social media posts with UTM tracking
- `clicks`: Click analytics with referrer, user agent, session tracking
- `donations`: Stripe payment records
- `automation_schedules`: Configurable schedules for content generation, autoposting, and page creation with jitter support

**Important**: Only content with `status='published'` appears on public landing pages.

## Development Commands

```bash
# Development
npm run dev                    # Start Next.js dev server
npm run build                  # Build for production
npm run lint                   # Run ESLint

# Supabase (run from project root)
supabase db push              # Apply migrations
supabase gen types typescript --linked > supabase/types.ts  # Regenerate types
supabase functions deploy <name>  # Deploy edge function

# Facebook automation scripts
npm run create-fb-pages       # Generate page ideas and metadata
npm run create-fb-pages-full  # Full workflow: create + customize + welcome post
npm run insert-fb-pages       # Save pages to database
```

## API Routes Structure

```
/api
├── /content
│   ├── /generate    - Generate content with AI
│   ├── /approve     - Approve pending content
│   └── /reject      - Reject pending content
├── /social
│   ├── /post        - Post to social media platforms
│   └── /post-single - Post a single content item (called by autopost orchestrator)
├── /trending
│   ├── /fetch       - Fetch trending topics
│   └── /add         - Manually add topic
├── /facebook/pages
│   ├── /create      - Create new Facebook page
│   └── /customize   - Customize page appearance
├── /automation
│   ├── /schedule    - Get/update automation schedules (content_generation, autopost, page creation)
│   └── /jobs
│       ├── /content-generation - Automated content generation job (called by pg_cron)
│       └── /autopost - Orchestrator that spawns parallel post requests (called by pg_cron)
└── /auth
    ├── /login       - User login
    ├── /signup      - User signup
    ├── /logout      - User logout
    └── /callback    - OAuth callback
```

## Key Features & Patterns

### Structured AI Outputs

Uses Vercel AI SDK's `generateObject()` with Zod schemas for type-safe, structured responses:

```typescript
const contentSchema = z.object({
  headline: z.string(),
  slug: z.string(),
  explainer_text: z.string(),
  manipulation_tactics: z.array(z.string()),
  sources: z.array(z.object({...})),
  image_prompt: z.string()
});

const { object } = await generateObject({
  model: anthropic('claude-3-7-sonnet-20250219'),
  schema: contentSchema,
  prompt: '...'
});
// Returns fully typed, validated object
```

### Dynamic Landing Pages

Uses Next.js dynamic routes `[slug]` for SEO-friendly URLs:

- Route: `/src/app/[slug]/page.tsx`
- URL: `/you-wont-believe-what-biden-just-banned`
- Fetches content by `slug` field from `generated_content` table
- Only displays content where `status='published'`

### Account Rotation

Database-backed rotation state prevents in-memory loss on restart:

- Stores current index per platform in `account_rotation_state` table
- Tracks account health (active/banned/rate_limited) in `facebook_pages`
- Automatically skips banned or rate-limited accounts

### Multi-Source Trending

Aggregates topics from multiple sources with configurable weights:

- Reddit RSS feeds from partisan subreddits
- NewsAPI for breaking news
- Future: X API trending (when budget allows)

Each source tagged with `sentiment_bias` (left/right/neutral) for balanced content generation.

## Testing Strategy

- **Unit tests**: Test services in isolation with mocked dependencies
- **Integration tests**: Test API routes with local Supabase
- **Manual testing**: Use `/test-generate` page to verify AI integration
- **Dry-run mode**: Set `CONFIG.DRY_RUN.enabled = true` to preview without posting

## Deployment

Deploys to Netlify with automatic builds on push to `main`:

```bash
# Deploy to production
netlify deploy --prod

# Or link GitHub for auto-deployment
netlify link
```

**Environment variables** must be set in Netlify dashboard (see `.env.example`).

## Automation

Uses Supabase `pg_cron` for scheduled posting with jitter support:

```sql
-- Schedule autoposting with random timing variation
SELECT cron.schedule(
  'autopost-evening',
  '0 20 * * *',  -- Base time: 8pm UTC daily
  $$
    -- Add random 0-10 minute delay (jitter) to appear human
    SELECT pg_sleep(floor(random() * 600)::int);

    -- Invoke Supabase Edge Function for posting
    SELECT net.http_post(
      url := 'https://yourproject.supabase.co/functions/v1/autopost',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || current_setting('app.settings.anon_key')
      ),
      body := jsonb_build_object('batch_size', 5)
    );
  $$
);
```

**Why pg_cron over Netlify?**

- **Longer runtime**: 10 minutes vs 30 seconds (allows flexible jitter)
- **Built-in retries**: 5 attempts with 10s backoff on failure
- **Better monitoring**: Query `cron.job_run_details` for execution history
- **No deployment needed**: Update schedules via SQL migration
- **Native jitter support**: `pg_sleep(random())` for human-like timing

### Architecture Flow

```
pg_cron (scheduled with jitter)
    ↓
NextJS API: /api/automation/jobs/autopost (orchestrator)
    ↓
Fetches N approved items (status='approved', where N = batch_size)
    ↓
Spawns N parallel API calls to /api/social/post-single
    ↓
Each call independently posts to Facebook/X via FacebookPoster service
    ↓
Updates status to 'published' and records post in database
```

**Why parallel posting?**

- **Avoids Netlify timeout**: Each independent call stays under 30s limit
- **Batch processing**: Can post 4+ items simultaneously without sequential delays
- **Fault isolation**: One failed post doesn't block others
- **Better performance**: Posts complete in ~20s total instead of 60-80s sequential

### Jitter Configuration

**Purpose**: Randomize posting times to avoid detection patterns and appear more human.

**Implementation Options**:

1. **Fixed range jitter** (recommended):

```sql
-- Post at 8pm ±5 minutes (7:55pm - 8:05pm)
SELECT pg_sleep(floor(random() * 600 - 300)::int);
```

2. **Variable range jitter**:

```sql
-- Post within a 2-hour window after 8pm
SELECT pg_sleep(floor(random() * 7200)::int);
```

3. **Weighted jitter** (prefer earlier posting):

```sql
-- Exponential distribution favoring sooner posting
SELECT pg_sleep(floor((-ln(random()) * 600))::int);
```

**Config in `src/config/constants.ts`**:

```typescript
POSTING: {
  jitter: {
    enabled: true,
    minSeconds: -300,  // Up to 5 min before
    maxSeconds: 300,   // Up to 5 min after
  }
}
```

### Managing Cron Jobs

```bash
# View all scheduled jobs
psql "..." -c "SELECT * FROM cron.job;"

# View job execution history
psql "..." -c "SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;"

# Update job schedule
psql "..." -c "SELECT cron.alter_job(job_id, schedule := '0 */3 * * *');"

# Unschedule a job
psql "..." -c "SELECT cron.unschedule('autopost-evening');"
```

Or create/update via migrations in `supabase/migrations/`.

### Dashboard Schedule Controls

The dashboard (`/dashboard`) includes UI controls for managing automation schedules:

**Features:**

- **Enable/disable** automation jobs (autoposting, page creation)
- **Schedule picker** - Set hour, minute, and days of week
- **Jitter configuration** - Randomize timing ±0-60 minutes
- **Batch size** - Number of items to process per run
- **Run statistics** - View total runs and last execution time

**How it works:**

1. Admin updates schedule in dashboard UI
2. UI calls `/api/automation/schedule` endpoint
3. API updates `automation_schedules` table
4. API calls `update_cron_schedule()` SQL function
5. Function updates/creates pg_cron job dynamically
6. Job executes at configured time with jitter

**Schedule defaults:**

- **Content generation**: Daily at 6am UTC, ±5min jitter, batch of 10 topics
- **Autoposting**: Daily at 8pm UTC, ±5min jitter, batch of 5 posts
- **Page creation**: Sundays at 2am UTC, ±5min jitter, batch of 3 pages

Changes take effect immediately - no code deployment required.

**Content Generation Workflow:**

The `content_generation` automation job runs daily to create new content for human review:

1. **Fetch trending topics** from all enabled sources (Reddit, NewsAPI, fact-checkers, etc.)
2. **Score and filter** topics by contention score and sensationalism
3. **Generate content** for top N topics (default: 10):
   - AI-generated headline (partisan angle)
   - Educational explainer text
   - Manipulation tactics breakdown
   - Credible sources with fact-checks
   - Image (Wikimedia or AI-generated)
4. **Store with status='pending'** for human review in dashboard
5. Admin reviews and approves content → `status='approved'`
6. Approved content is posted by `autopost` job → `status='published'`

This fully automates the content pipeline while maintaining human oversight.

## Ethical Guidelines

### ✅ Always Do:

- Expose manipulation equally on both political sides
- Provide factual, well-sourced educational content
- Track and measure actual impact
- Maintain complete financial transparency
- Respect user intelligence and autonomy

### ❌ Never Do:

- Take partisan positions in content
- Create actual misinformation, even temporarily
- Target individuals or private citizens
- Hide methods or funding sources
- Post without human review (all content must be `status='approved'` before posting)

## Cost Estimates

**Per post** (Facebook only):

- Headline generation: ~$0.01
- Image generation: ~$0.08
- Platform posting: $0 (Facebook is free)
- **Total: ~$0.09/post**

**Monthly** (20 posts/day):

- AI costs: ~$54
- Supabase Pro: $25 (includes pg_cron, Edge Functions, storage)
- **Total: ~$79/month**

Add X API: +$200/month for basic tier

## Key Files to Understand

1. `src/config/constants.ts` - All configuration levers
2. `src/lib/di-container.ts` - Service registration
3. `src/services/content/VercelAIContentGenerator.ts` - AI content generation
4. `src/app/[slug]/page.tsx` - Dynamic landing page
5. `src/app/dashboard/review/[contentId]/page.tsx` - Human review interface
6. `supabase/migrations/001_initial_schema.sql` - Database schema

## Common Tasks

### Add a new AI provider

1. Create class implementing `IContentGenerator` or `IImageGenerator`
2. Register in `src/lib/di-container.ts`
3. Update `CONFIG.AI.models` with new provider
4. No other code changes needed

### Add a new social platform

1. Create class implementing `ISocialMediaPoster`
2. Register in DI container
3. Add to `CONFIG.POSTING.platforms`
4. Platform automatically included in posting workflow

### Add a new trending source

1. Create class implementing `ITrendingService`
2. Register in DI container
3. Add to `CONFIG.TRENDING.sources`
4. Source automatically included in aggregation

## Important Notes

- **Always test locally** before deploying (use dry-run mode)
- **Run Supabase commands from project root** (not from `supabase/` folder)
- **Never commit secrets** (.env files are gitignored)
- **Use structured outputs** for AI generation (Zod schemas ensure type safety)
- **Human review required** - All AI content must be manually approved before going live
- **Status flow**: pending → approved → published (or pending → rejected)
- **Landing pages** only show content where `status='published'`

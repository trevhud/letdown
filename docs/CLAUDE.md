# CLAUDE.md - Letdown Development Guidelines

This file provides guidance to Claude Code when working with the Letdown codebase.

## Project Overview

**Letdown** is a media literacy project that uses social media manipulation tactics to educate people about fake news and clickbait. It's an automated system that posts provocative headlines on X (Twitter) and Facebook, which lead to educational landing pages instead of confirming biases.

## Core Mission

- **Non-partisan**: Expose manipulation equally on both political sides
- **Educational**: The goal is awareness and pattern recognition, not division
- **Transparent**: All methods, funding, and tactics are publicly disclosed
- **Automated**: AI-powered to scale the educational message

## Architecture Principles

### 1. Dependency Injection (DI) Pattern

All services MUST follow the interface → implementation pattern:

```typescript
// ✅ Correct: Define interface first
interface IContentGenerator {
  generateHeadline(topic: string, sentiment: 'left' | 'right'): Promise<string>;
}

// ✅ Correct: Implement interface
class VercelAIContentGenerator implements IContentGenerator {
  async generateHeadline(topic: string, sentiment: 'left' | 'right'): Promise<string> {
    // Implementation
  }
}

// ❌ Wrong: Direct implementation without interface
class ContentGenerator {
  async generateHeadline(...) { }
}
```

**Why?** This allows us to swap AI providers, social platforms, or payment processors without touching business logic.

### 2. Single Responsibility Principle

Each function and file should have ONE clear job:

```typescript
// ✅ Correct: One responsibility
async function scoreTopicByEngagement(topic: TrendingTopic): Promise<number> {
  return topic.likes + topic.shares * 2 + topic.comments * 3;
}

// ❌ Wrong: Multiple responsibilities
async function scoreAndFilterTopics(
  topics: TrendingTopic[]
): Promise<TrendingTopic[]> {
  // Scoring logic
  // Filtering logic
  // Sorting logic
  return sorted;
}
```

**Why?** Single-purpose functions are easier to test, debug, and maintain.

### 3. Provider Swappability

All external services must be swappable via configuration:

```typescript
// ✅ Correct: Provider configured, not hardcoded
const contentGenerator =
  container.resolve<IContentGenerator>('contentGenerator');

// ❌ Wrong: Hardcoded provider
import { OpenAIContentGenerator } from './openai';
const contentGenerator = new OpenAIContentGenerator();
```

**Why?** We may need to switch from OpenAI to Anthropic, or from Replicate to DALL-E, without rewriting code.

## Tech Stack & Current State (2025)

### Social Media APIs

**X (formerly Twitter):**

- Official API is expensive ($200/month basic, $5K/month pro)
- Consider third-party APIs (~$10/month) for MVP
- Account bans are expected; rotation strategy required
- Use X Developer Portal: https://developer.x.com

**Facebook Graph API:**

- Version 22.0 (current as of 2025)
- Requires business verification and app review
- New permissions: `pages_manage_posts` and `pages_read_engagement` (replaces old `publish_pages`)
- Free to use, but setup is complex
- Documentation: https://developers.facebook.com

**Platform Policy Context:**

- Meta eliminated third-party fact-checking in January 2025
- Community Notes model is now standard
- Political content restrictions have been relaxed
- This creates opportunity for our educational approach

### AI Services

**Vercel AI SDK** (naming is legacy, works anywhere):

- Supports: OpenAI, Anthropic (Claude 3.7 Sonnet), Google (Gemini 2.0 Flash), Groq, Together AI
- OpenRouter provider gives access to 300+ models
- Provider-agnostic - use any model via unified API
- Works perfectly with Netlify (despite "Vercel" in the name)
- Documentation: https://ai-sdk.dev

**Replicate (Images):**

- Pay-as-you-go: ~$0.08 per image
- Multiple models available (Ideogram V2, Flux, etc.)
- Hardware-based pricing (CPU vs GPU tiers)
- Documentation: https://replicate.com/docs

### Database & Automation

**Supabase:**

- Postgres database with real-time features
- Edge Functions (Deno runtime) for serverless logic (if needed)
- Use Supabase CLI for all operations
- Run from project root: `supabase [command]` (NOT from supabase/ folder)
- **Note:** Scheduled jobs handled by Netlify, not Supabase

**Automation Strategy:**

- Netlify Scheduled Functions call API route directly
- No webhook complexity, native to platform
- Function timeouts: 10s free, 26s pro, 15min background (pro)

## Project Structure

```
letdown/
├── src/
│   ├── app/                           # Next.js 15 App Router
│   │   ├── (public)/                 # Public-facing pages
│   │   │   ├── reveal/[postId]/      # Educational landing page
│   │   │   ├── transparency/         # Financial disclosure
│   │   │   └── layout.tsx
│   │   ├── (admin)/                  # Protected admin area
│   │   │   ├── dashboard/            # Analytics & controls
│   │   │   └── layout.tsx
│   │   └── api/                      # API routes
│   │       ├── cron/                 # Webhook endpoints
│   │       ├── trending/             # Topic fetching
│   │       ├── content/              # Content generation
│   │       ├── social/               # Platform posting
│   │       ├── analytics/            # Tracking
│   │       └── donate/               # Stripe integration
│   ├── services/                      # Business logic (DI pattern)
│   │   ├── interfaces/               # TypeScript interfaces
│   │   │   ├── ITrendingService.ts
│   │   │   ├── IContentGenerator.ts
│   │   │   ├── IImageGenerator.ts
│   │   │   ├── ISocialMediaPoster.ts
│   │   │   ├── IAnalyticsService.ts
│   │   │   └── IPaymentService.ts
│   │   ├── trending/                 # Topic monitoring implementations
│   │   │   ├── XTrendingService.ts
│   │   │   └── FacebookTrendingService.ts
│   │   ├── content/                  # AI text generation
│   │   │   └── VercelAIContentGenerator.ts
│   │   ├── images/                   # AI image generation
│   │   │   └── ReplicateImageGenerator.ts
│   │   ├── social/                   # Platform posting
│   │   │   ├── XPoster.ts
│   │   │   └── FacebookPoster.ts
│   │   ├── analytics/                # Tracking & metrics
│   │   │   └── SupabaseAnalyticsService.ts
│   │   └── payments/                 # Donations
│   │       └── StripeDonationService.ts
│   ├── lib/
│   │   ├── di-container.ts           # DI setup & registration
│   │   ├── supabase.ts               # Supabase client
│   │   └── utils.ts                  # Shared utilities
│   ├── types/
│   │   ├── trending.ts               # Topic types
│   │   ├── content.ts                # Content types
│   │   ├── post.ts                   # Social post types
│   │   ├── analytics.ts              # Analytics types
│   │   └── donation.ts               # Payment types
│   └── config/
│       └── constants.ts              # All configuration levers
├── supabase/
│   ├── migrations/                   # Database schema
│   │   └── 001_initial_schema.sql
│   └── functions/                    # Edge functions (if needed)
└── docs/
    └── IMPLEMENTATION.md             # Detailed phase plan
```

## Development Workflow

### Testing Philosophy

- **Always test locally before deploying** - Never push to production without local verification
- **Test in isolation** - Create isolated tests for each service
- **Mock external services** - Don't hit real APIs in tests
- **Use Supabase local development** - `supabase start` for local database

### Code Quality

- **TypeScript strict mode** - All code must pass type checking
- **ESLint rules** - Follow Next.js recommended + project-specific rules
- **No placeholders** - Working implementations only, no TODOs in production
- **DRY principle** - Don't repeat yourself; extract shared logic

### Git Workflow

- Commit early, commit often
- Use conventional commits: `feat:`, `fix:`, `docs:`, `refactor:`
- Always test before committing
- Deploy via Netlify (automatic on push to main)

### Supabase Commands

Always run from project root:

```bash
# ✅ Correct
supabase db push
supabase functions deploy ai-service
supabase gen types typescript --linked > supabase/types.ts

# ❌ Wrong
cd supabase && supabase db push
```

After making changes to Edge Functions, always deploy:

```bash
supabase functions deploy [function-name]
```

## Configuration Management

All operational levers live in `src/config/constants.ts` and are editable via `/dashboard`:

```typescript
export const CONFIG = {
  POSTING: {
    frequency: '0 */6 * * *', // Cron schedule (every 6 hours)
    batchSize: 5, // Posts per cycle
    platforms: ['x', 'facebook'], // Enabled platforms
  },
  CONTENT: {
    sentimentSplit: 0.5, // 50% left, 50% right
    topicsToAvoid: [], // Admin-configurable blacklist
    minEngagementScore: 1000, // Threshold for posting
  },
  ACCOUNTS: {
    x: ['handle1', 'handle2'], // Account rotation pool
    facebook: ['Concerned Citizens of USA', 'Truth Seekers'],
  },
  AI: {
    textProvider: 'anthropic', // Swappable: openai, anthropic, google
    imageProvider: 'replicate', // Swappable: replicate, dalle, midjourney
    temperature: 0.8, // Creativity level
    maxTokens: 500, // Response length
  },
  ANALYTICS: {
    trackClicks: true,
    trackShares: true,
    trackDonations: true,
  },
};
```

## Database Schema

See `supabase/migrations/001_initial_schema.sql` for full schema.

Key tables:

- `trending_topics` - Cached trending topics from social platforms
- `generated_content` - AI-generated headlines, images, and explainers
- `posts` - Social media posts with platform-specific data
- `clicks` - Click tracking for analytics
- `engagements` - Shares, comments, likes
- `donations` - Stripe payment records
- `config` - Dynamic configuration overrides

## Ethical Guidelines

When working on this codebase, remember:

### ✅ DO:

- Expose manipulation tactics on BOTH political sides equally
- Provide factual, well-sourced educational content
- Track real impact and adjust based on data
- Maintain transparency about methods and costs
- Respect users' intelligence and autonomy

### ❌ DON'T:

- Take partisan positions in any content
- Create actual misinformation, even temporarily
- Target individuals or private citizens
- Use manipulative tactics beyond the initial headline
- Hide methods or funding sources

### Educational Content Standards:

- All "reveal" pages must be factual and cite sources
- Side-by-side comparisons must be accurate representations
- Manipulation tactics explained must be real and documented
- Financial transparency must be complete and updated

## API Cost Management

Track and optimize costs:

- **X API**: $200/month minimum (or use $10/month alternative)
- **Facebook API**: Free, but requires setup overhead
- **Vercel AI SDK**: Varies by provider (~$0.002-0.03 per 1K tokens)
- **Replicate**: ~$0.08 per image
- **Netlify Hosting**: Free tier available, $19/month for pro (longer timeouts)
- **Supabase**: Free for 500MB, $25/month for pro

Budget per post (estimated):

- Headline generation: $0.01
- Image generation: $0.08
- Platform posting: $0 (Facebook is free)
- **Total: ~$0.09 per post** (Facebook only)

At 20 posts/day:

- AI costs: ~$54/month
- Netlify Pro: $19/month (for longer timeouts)
- Supabase: $25/month
- **Total: ~$98/month** (Facebook only, no X)

## Common Patterns

### Adding a New Service

1. Define interface in `src/services/interfaces/`
2. Implement in appropriate folder under `src/services/`
3. Register in `src/lib/di-container.ts`
4. Use via dependency injection in API routes or components

### Adding a New AI Provider

1. Create implementation in `src/services/content/` or `src/services/images/`
2. Implement existing interface (IContentGenerator or IImageGenerator)
3. Update DI container with new provider
4. Add provider option to `src/config/constants.ts`
5. No other code changes needed!

### Adding a New Social Platform

1. Define platform-specific types in `src/types/post.ts`
2. Implement ISocialMediaPoster interface
3. Add platform to CONFIG.POSTING.platforms
4. Register in DI container
5. Platform automatically included in rotation

## Testing Strategy

### Unit Tests

- Test each service in isolation
- Mock external dependencies (APIs, database)
- Use Jest + React Testing Library
- Coverage target: 80%+

### Integration Tests

- Test API routes with local Supabase
- Test DI container resolution
- Test end-to-end workflows locally

### Manual Testing

- Always test content generation before deploying
- Verify social media posting with test accounts
- Check analytics tracking in dashboard
- Test donation flow in Stripe test mode

## Deployment Checklist

Before deploying to production:

- [ ] All tests passing
- [ ] TypeScript checks passing
- [ ] Environment variables set in Netlify
- [ ] Netlify scheduled functions configured
- [ ] Supabase migrations applied
- [ ] Social media accounts ready (or test mode enabled)
- [ ] Stripe webhook configured
- [ ] Analytics dashboard accessible
- [ ] Error monitoring set up (Sentry/LogRocket)

## Useful Resources

- [Next.js 15 Docs](https://nextjs.org/docs)
- [Vercel AI SDK](https://ai-sdk.dev/docs/introduction)
- [Netlify Docs](https://docs.netlify.com)
- [Netlify Functions](https://docs.netlify.com/functions/overview/)
- [Netlify Scheduled Functions](https://docs.netlify.com/functions/scheduled-functions/)
- [Supabase Docs](https://supabase.com/docs)
- [X API Reference](https://developer.x.com/en/docs/x-api)
- [Facebook Graph API](https://developers.facebook.com/docs/graph-api)
- [Replicate Docs](https://replicate.com/docs)
- [Stripe Docs](https://stripe.com/docs)

## Troubleshooting

### Supabase Issues

- Types out of sync? Run: `supabase gen types typescript --linked > supabase/types.ts`
- Edge function logs: Check Supabase dashboard (CLI logs broken as of 2025)
- Connection issues: Verify SUPABASE_SERVICE_ROLE_KEY is set

### API Issues

- X API 401: Check bearer token and API tier
- Facebook 403: Verify app review approval and permissions
- Vercel AI SDK errors: Check provider API key and model availability
- Replicate timeout: Large images take time; increase timeout

### Deployment Issues

- Netlify build fails: Check TypeScript errors locally first, verify netlify.toml
- Scheduled function not running: Check Functions tab logs, verify @netlify/functions installed
- Function timeout: Upgrade to Pro ($19/month) for 26s timeout, or use background functions (15min)
- Database connection: Ensure connection pooling enabled
- Environment variables: Make sure all variables are set in Site configuration

## Future Considerations

As the project evolves:

- **Multi-language support**: Prepare i18n infrastructure
- **Mobile app**: Consider React Native with shared services
- **Browser extension**: Detect clickbait in real-time
- **API for partners**: Allow media literacy orgs to use our data
- **ML feedback loop**: Train models on what works

---

**Remember:** This project aims to make people better at recognizing manipulation, not to manipulate them. Every design decision should serve that educational mission.

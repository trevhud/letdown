# Letdown

**Because the truth is less exciting than the lie.**

## What is Letdown?

Letdown is an automated media literacy project that uses social media's own manipulation tactics to teach people how to recognize fake news and partisan clickbait.

We post provocative, partisan headlines on X (formerly Twitter) and Facebook that look like typical rage bait. But when people click, instead of finding an article that confirms their biases, they land on an educational page that:

- Reveals the manipulation tactics used in the headline
- Shows side-by-side comparisons of how both sides spin the same story
- Teaches pattern recognition to spot future manipulation
- Exposes the financial incentives behind polarizing content

## The Mission

Multi-billion dollar tech companies profit from stealing our attention and driving us apart. We're no match for their algorithms alone—but we can learn to recognize the patterns.

Letdown is:

- **Non-partisan** - We expose manipulation on both sides
- **Transparent** - All tactics and funding are public
- **Educational** - The goal is awareness, not more division
- **Automated** - AI-powered to scale the message

## Why Now? (2025 Context)

In January 2025, Meta eliminated its third-party fact-checking program in the US, transitioning to a Community Notes model and removing policies that limited political content. Meanwhile, AI-generated misinformation has become nearly indistinguishable from real news. The landscape has changed—and we need new approaches to media literacy.

## How It Works

1. **Monitor Trending Topics** - Track what's going viral on social platforms
2. **Generate Clickbait** - AI creates partisan headlines and images (both left and right versions)
3. **Post to Social Media** - Automated posting via account rotation
4. **Educate on Landing** - Clicks lead to educational content, not confirmation bias
5. **Track Impact** - Analytics measure effectiveness and optimize messaging

## Inspired By

Our approach draws from proven media literacy techniques:

- **Finland's model**: Teaching students to create fake news to understand how it works
- **NewseumED's "Cooking Up Clickbait"**: Hands-on learning about media manipulation
- **Community Notes approach**: Crowdsourced context and fact-checking

## Tech Stack

- **Frontend**: Next.js 15 (App Router) on Netlify
- **AI Text**: Vercel AI SDK (supports OpenAI, Anthropic Claude 3.7, Google Gemini 2.0, 300+ models via OpenRouter)
- **AI Images**: Replicate (~$0.08/image, multiple model options)
- **Database**: Supabase (Postgres + Edge Functions)
- **Payments**: Stripe (for mission support)
- **Automation**: Netlify Scheduled Functions

## Architecture Principles

- **Dependency Injection** - All services follow interface → implementation pattern
- **Single Responsibility** - One function, one job
- **Swappable Providers** - Easy to change AI providers, payment processors, social platforms
- **Configuration-Driven** - All levers accessible via admin dashboard

## Project Structure

```
letdown/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── (public)/          # Landing pages
│   │   ├── (admin)/           # Dashboard
│   │   └── api/               # API routes
│   ├── services/              # Business logic (DI pattern)
│   │   ├── interfaces/        # Service contracts
│   │   ├── trending/          # Topic monitoring
│   │   ├── content/           # AI generation
│   │   ├── images/            # Image generation
│   │   ├── social/            # Platform posting
│   │   ├── analytics/         # Tracking
│   │   └── payments/          # Donations
│   ├── lib/                   # Utilities & DI container
│   ├── types/                 # TypeScript definitions
│   └── config/                # Constants & levers
├── supabase/
│   └── migrations/            # Database schema
└── docs/
    └── IMPLEMENTATION.md      # Detailed build plan
```

## Getting Started

### Prerequisites

- Node.js 18+
- Supabase account
- Netlify account
- API keys (see below)

### API Costs & Considerations

**X (Twitter) API:**

- Basic tier: $200/month (10K posts/month)
- Pro tier: $5,000/month (1M posts/month)
- Alternative: Third-party APIs (~$10/month with limitations)

**Facebook Graph API:**

- Free to use, but requires:
  - Business verification
  - App review for `pages_manage_posts` permission
  - Page admin access

**AI Services:**

- Vercel AI SDK: Pay provider directly (OpenAI, Anthropic, etc.)
- Replicate: ~$0.08 per image generated

### Installation

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env.local
# Add your API keys to .env.local

# Run Supabase migrations
supabase db push

# Set up Supabase cron jobs
npm run setup-cron

# Run development server
npm run dev
```

### Environment Variables

```env
# Database
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# AI Services
# Choose one or more providers for Vercel AI SDK:
OPENAI_API_KEY=              # OpenAI (GPT-4, etc.)
ANTHROPIC_API_KEY=           # Anthropic (Claude 3.7 Sonnet)
GOOGLE_GENERATIVE_AI_API_KEY= # Google (Gemini 2.0 Flash)
# Or use OpenRouter for 300+ models:
OPENROUTER_API_KEY=

# Image generation
REPLICATE_API_KEY=

# Social Media
X_API_KEY=                    # X (formerly Twitter)
X_API_SECRET=
X_BEARER_TOKEN=

FACEBOOK_APP_ID=
FACEBOOK_APP_SECRET=
FACEBOOK_PAGE_ACCESS_TOKEN=

# Payments
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=

# Automation
CRON_SECRET=                  # Secure your webhook endpoint
```

## Development Workflow

1. **Local Development**: `npm run dev`
2. **Run Tests**: `npm test`
3. **Type Check**: `npm run type-check`
4. **Lint**: `npm run lint`
5. **Build**: `npm run build`

## Deployment

```bash
# Deploy to Netlify
netlify deploy --prod

# Or connect GitHub repo for auto-deployment
netlify link
```

## Configuration

All operational levers are in `src/config/constants.ts` and can be modified via the admin dashboard at `/dashboard`:

- **Posting frequency** - How often to generate and post
- **Batch size** - Number of posts per cycle
- **Sentiment split** - Ratio of left/right content
- **Topic filters** - Avoid specific subjects
- **Account rotation** - Manage social media accounts
- **AI settings** - Temperature, providers, models

## Analytics Dashboard

Access at `/dashboard`:

- Real-time click tracking
- Engagement metrics (shares, comments)
- Conversion rates (clicks → donations)
- Content performance (which topics/headlines work)
- A/B testing results
- Account health monitoring
- Cost tracking per post/topic

## Social Media Strategy

### Account Management

**X (formerly Twitter):**

- Individual personas (e.g., "@ConcernedCitizen2025")
- Account rotation to manage API limits and potential bans

**Facebook:**

- Group-based accounts (e.g., "Concerned Citizens of USA")
- Page posting via Graph API v22.0
- Requires business verification and app review

### Expected Challenges

- **Platform bans**: Expected and planned for via account rotation
- **API costs**: X API is expensive; budget accordingly or use alternatives
- **Permission requirements**: Facebook requires extensive verification
- **Rate limits**: Both platforms have strict posting limits

## Legal & Ethical Considerations

✅ **What we do:**

- Reveal the truth immediately (no prolonged deception)
- Provide educational content, not misinformation
- Transparent about methods and funding
- Equal treatment of all political perspectives
- Track and measure actual impact

⚠️ **Risks we accept:**

- Platform TOS violations (account bans expected)
- User frustration (by design - leads to awareness)
- Potential backlash from partisan actors

❌ **What we don't do:**

- Publish actual fake news (headlines lead to education)
- Target individuals or private citizens
- Spread misinformation, even temporarily
- Take partisan positions

## Support the Mission

Fighting algorithmic manipulation takes resources. If this project opened your eyes, help us open others.

**Where donations go:**

- 40% - AI costs (text generation, image creation)
- 30% - Social media API fees (X, Facebook)
- 20% - Infrastructure (hosting, database)
- 10% - Content quality assurance

See our [Transparency Page](/transparency) for real-time financial disclosure.

[Donate Now](/donate)

## Contributing

This is an experiment in media literacy. Contributions welcome, but remember:

- **Stay non-partisan** - Equal opportunity manipulation exposure
- **Maintain quality** - Educational content must be factual and well-sourced
- **Respect users** - The goal is awareness, not humiliation
- **Follow architecture** - Use DI pattern, single responsibility

See [CLAUDE.md](./CLAUDE.md) for development guidelines.

## Roadmap

**Phase 1 (Current)**: MVP with manual posting

- ✅ Landing page with side-by-side comparisons
- ✅ Basic analytics tracking
- ⏳ Manual headline generation and posting

**Phase 2**: Automation

- ⏳ Trending topic monitoring
- ⏳ AI content generation pipeline
- ⏳ Automated social media posting
- ⏳ Supabase Cron integration

**Phase 3**: Optimization

- ⏳ A/B testing framework
- ⏳ Advanced analytics and insights
- ⏳ Multi-platform support
- ⏳ Community contributions

**Phase 4**: Scale

- ⏳ International expansion
- ⏳ Multiple language support
- ⏳ Partnership with media literacy orgs
- ⏳ Open-source toolkit for others

## Research & Resources

- [Meta's 2025 Policy Changes](https://developers.facebook.com/blog/post/2025/01/21/introducing-graph-api-v22-and-marketing-api-v22/)
- [Finland's Media Literacy Approach](https://medialiteracynow.org/)
- [NewseumED: Cooking Up Clickbait](https://newseumed.org/tools/lesson-plan/cooking-clickbait)
- [X API Documentation](https://developer.x.com/en/docs/x-api)
- [Vercel AI SDK](https://ai-sdk.dev/docs/introduction)

## License

MIT License - See LICENSE file for details

## Contact

- Issues: [GitHub Issues](https://github.com/yourusername/letdown/issues)
- Discussions: [GitHub Discussions](https://github.com/yourusername/letdown/discussions)

---

_"The best way to expose a lie is to tell the truth. The best way to expose the truth is to tell it louder than the lie."_

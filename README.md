# Letdown

**Using social media's own manipulation tactics to teach people how to recognize them.**

Letdown is an AI-powered media literacy platform that generates provocative, partisan clickbait headlines and posts them to Facebook. When users click, expecting rage-confirming content, they instead land on an educational page that reveals exactly how the headline manipulated them -- what psychological triggers it exploited, what tactics it used, and how to spot them in the wild.

The disappointment of not getting the outrage you came for *is* the lesson.

---

## How It Works

Letdown runs an automated pipeline that mirrors how real misinformation spreads, but redirects the outcome toward education:

1. **Fetch trending topics** -- RSS feeds from fact-checkers (Snopes, PolitiFact, FactCheck.org), partisan outlets (Breitbart, Daily Wire, InfoWars, ZeroHedge), Reddit, and news APIs surface what people are already arguing about.

2. **Score and filter** -- Topics are scored by contention level. Boring, mainstream stories are deprioritized. Conspiracy theories, partisan spin, and clickbait-worthy topics rise to the top.

3. **Generate content with AI** -- Using Claude, GPT-4, or Gemini (configurable and A/B testable), the system generates a fabricated clickbait headline from either a left-leaning or right-leaning perspective. It also generates a factual explainer that debunks the headline, a list of manipulation tactics employed, verified sources from fact-checking organizations, and an AI-generated sensationalist image via Replicate.

4. **Route to Facebook pages by sentiment** -- Left-leaning headlines go to left-leaning pages. Right-leaning headlines go to right-leaning pages. Page selection uses rotation to distribute load and avoid rate limits. Pages are auto-balanced across the political spectrum.

5. **User clicks, lands on the reveal** -- The landing page opens with "Warning! You Just Clicked on Fake News," then walks the user through the psychology of why they clicked (confirmation bias, emotional triggers, familiarity heuristics), shows them the specific tactics used in the headline, links to verified sources, and invites them to share the lesson with others.

6. **Track everything** -- Click tracking with UTM parameters traces which pages, models, headlines, and topics drive the most engagement. Scroll depth and time-on-page measure whether people actually read the educational content.

---

## Features

- **Multi-provider AI content generation** -- Claude, GPT-4, Gemini, and 300+ models via OpenRouter. Weighted model selection enables A/B testing across providers.
- **Web search grounding** -- AI-generated explainers are grounded in real fact-check results from Anthropic web search and Tavily, with source URL validation to prevent hallucinated citations.
- **Facebook Graph API automation** -- Automated posting to managed Facebook pages with token management, post verification, retry logic, and rate limiting.
- **Sentiment-based page routing** -- Content is routed to politically-aligned Facebook pages so headlines reach the audience most susceptible to that framing.
- **Trending topic pipeline** -- Pulls from 10+ RSS sources across the political spectrum, scores topics by contention level, and filters for maximum clickbait potential.
- **Image generation** -- Replicate for AI-generated sensationalist imagery; Wikimedia Commons for real photos of public figures (with proper attribution).
- **Click tracking and analytics** -- UTM-parameterized links track source page, AI model, prompt variant, and content performance. Admin dashboard shows engagement metrics.
- **Stripe donations** -- Configurable donation amounts with webhook handling and a public transparency page showing where money goes.
- **Content review pipeline** -- Generated content goes through pending/approved/rejected workflow before publishing. Admin dashboard for review and moderation.
- **Autonomous and manual modes** -- Cron-based autonomous posting or manual control through the admin dashboard.
- **Dry run mode** -- Test the full pipeline without actually posting to Facebook.

---

## Ethics

This project deliberately uses manipulative tactics for educational purposes. That tension is the point -- and it requires careful boundaries.

**The core rule:** Headlines can be misleading. Landing pages must be 100% factual. The bait is the lesson; everything after the click is truth.

What Letdown will never do: create fake identities, run bot networks, circumvent platform security, cloak content, or publish misinformation on its educational pages.

The full ethical framework, including decision criteria, gray areas, emergency stop conditions, and a phased approach to scaling, is documented in [docs/ETHICS.md](./docs/ETHICS.md).

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 15 (App Router) |
| Database | Supabase (PostgreSQL) |
| AI Text | Vercel AI SDK with Anthropic, OpenAI, Google providers |
| AI Images | Replicate |
| Social | Facebook Graph API v21.0 |
| Payments | Stripe |
| Styling | Tailwind CSS 4 |
| DI | tsyringe |
| Validation | Zod |
| Trending | rss-parser, NewsAPI, Reddit RSS |
| Deployment | Vercel / Netlify |

---

## Getting Started

### Prerequisites

- Node.js 18+
- A Supabase project
- At least one AI provider API key (Anthropic, OpenAI, or Google)
- Facebook App with `pages_manage_posts` permission (for posting)
- Stripe account (for donations, optional)

### Installation

```bash
git clone https://github.com/trevhud/letdown.git
cd letdown
npm install
```

### Environment Setup

```bash
cp .env.example .env.local
```

Required variables:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# AI (at least one)
ANTHROPIC_API_KEY=
OPENAI_API_KEY=
GOOGLE_GENERATIVE_AI_API_KEY=

# Image generation
REPLICATE_API_KEY=

# Facebook
FACEBOOK_APP_ID=
FACEBOOK_APP_SECRET=
FACEBOOK_PAGE_ACCESS_TOKEN=

# Stripe (optional)
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
```

### Database Setup

```bash
supabase db push
```

### Run

```bash
npm run dev
```

The app starts at `http://localhost:3005`. The admin dashboard is at `/dashboard`.

---

## Project Structure

```
letdown/
  src/
    app/                          # Next.js App Router
      [slug]/                     # Dynamic reveal/landing pages
      dashboard/                  # Admin dashboard (review, analytics, posting)
      api/                        # API routes (content generation, posting, tracking)
      donate/                     # Stripe donation flow
      transparency/               # Public financial transparency page
    services/
      content/                    # AI content generation (Vercel AI SDK)
      images/                     # Image generation (Replicate, Wikimedia)
      social/                     # Facebook posting with rotation and verification
      trending/                   # RSS fetchers for 10+ sources, scoring, filtering
      facebook/                   # Page creation, customization, balancing, sync
      donations/                  # Stripe integration
      analytics/                  # Click tracking
      search/                     # Web search providers (Anthropic, Google, OpenAI, Tavily)
      interfaces/                 # Service contracts (DI pattern)
    lib/                          # DI container, Supabase clients, shared utilities
    config/                       # Operational constants and tuning parameters
    components/                   # React components (click tracker, review banner, etc.)
  supabase/
    migrations/                   # Database schema
  scripts/                        # Utility scripts (Facebook page management, testing)
  docs/                           # Ethics framework, architecture decisions, strategy docs
```

---

## License

MIT -- see [LICENSE](./LICENSE).

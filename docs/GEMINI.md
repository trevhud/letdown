# GEMINI.md - Letdown Project Context

This document provides a comprehensive overview of the Letdown project for AI-assisted development.

## 1. Project Overview

**Letdown** is a highly sophisticated, automated media literacy project. Its mission is to educate the public about fake news and partisan clickbait by using social media's own manipulation tactics for an educational purpose.

### How It Works:

1.  **Content Generation:** The system autonomously identifies trending topics and uses AI (Vercel AI SDK, Replicate) to generate provocative, partisan headlines and accompanying images.
2.  **Social Media Posting:** This content is posted to social media platforms (starting with Facebook) through a resilient, decentralized network of accounts.
3.  **The "Letdown":** When a user clicks the link, they are not taken to a biased article. Instead, they land on an educational page that deconstructs the manipulation tactics used in the headline, provides factual context, and shows how both political sides spin the issue.

### Architecture & Technology:

- **Frontend & API:** Next.js 15 (App Router) with TypeScript.
- **Database:** Supabase (Postgres).
- **AI (Text):** Vercel AI SDK, allowing for swappable models (Anthropic Claude, OpenAI GPT, Google Gemini).
- **AI (Images):** Replicate.
- **Core Principle: Anti-Fragility:** The entire infrastructure is designed to be a resilient, self-healing, and decentralized "hydra." It assumes components (accounts, domains, apps) will be banned and is designed to autonomously recover and grow stronger under pressure (the "Hydra Protocol").
- **OPSEC:** The project uses advanced operational security, including large pools of domains and Facebook Apps, residential/mobile proxy networks, and AI-powered account creation/management to evade platform detection.

---

## 2. Building and Running

### Installation:

```bash
npm install
```

### Environment Setup:

1.  Create a `.env.local` file in the project root.
2.  Populate it with the necessary API keys and secrets as detailed in `SETUP.md`. This includes credentials for:
    - Supabase
    - AI Services (Anthropic, Replicate, etc.)
    - Facebook App & Page tokens
    - Stripe (for donations)

### Database Setup:

```bash
# Link your local repository to your Supabase project
supabase link --project-ref <your-project-ref>

# Push the initial database schema
supabase db push
```

### Running the Project Locally:

```bash
npm run dev
```

### Testing:

The testing philosophy emphasizes isolated unit tests with mocked external services.

```bash
# Run all tests
npm test
```

---

## 3. Development Conventions

Development practices are detailed in `CLAUDE.md`.

- **Dependency Injection (DI):** The project strictly uses a DI pattern with `tsyringe`. All external services (AI providers, social platforms, payment services) must be abstracted behind an interface (`src/services/interfaces/`) to ensure they are swappable.
- **Single Responsibility Principle:** Functions and modules should be small and have one clear job.
- **Coding Style:** TypeScript with `strict` mode enabled. Code is linted with ESLint using Next.js recommended rules.
- **Git Workflow:** Commits should follow the Conventional Commits specification (e.g., `feat:`, `fix:`, `docs:`, `refactor:`).
- **Database Migrations:** All database schema changes must be managed through migration files in the `supabase/migrations` directory and applied with `supabase db push`.

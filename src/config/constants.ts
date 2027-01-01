export const CONFIG = {
  POSTING: {
    frequency: '0 */6 * * *', // Every 6 hours (Netlify Scheduled Functions)
    batchSize: 5,
    platforms: ['facebook'] as const, // Start with Facebook (free), add X later ($200/month)
  },
  CONTENT: {
    sentimentSplit: 0.5, // 50/50 left/right (no neutral)
    allowedSentiments: ['left', 'right'] as const, // Only generate partisan content
    topicsToAvoid: [] as string[], // Admin-configurable blacklist
    minEngagementScore: 1000,
  },
  AI: {
    // Active models routed through Cloudflare AI Gateway Unified Billing (env.AI.run)
    activeModel: {
      provider: 'cloudflare-ai-gateway',
      model: 'xai/grok-4.20-0309-non-reasoning',
    },
    decisionModel: '@cf/cloudflare/clef-2',
    fallbackModel: '@cf/deepseek-ai/deepseek-v4.1-flash-1214',
    imageModel: '@cf/black-forest-labs/flux-2-klein-9b',

    // Multi-model support with weighted selection for A/B testing (future use)
    models: [
      {
        provider: 'cloudflare-ai-gateway',
        model: 'xai/grok-4.20-0309-non-reasoning',
        weight: 0.6,
      },
      {
        provider: 'cloudflare-ai-gateway',
        model: '@cf/deepseek-ai/deepseek-v4.1-flash-1214',
        weight: 0.4,
      },
    ],
    // Prompt variants for A/B/C/D testing (equal 25% split)
    prompts: {
      provocative: {
        template:
          'Create a high-emotion partisan clickbait headline about "{topic}" from a {sentiment}-leaning perspective designed to confirm biases and trigger outrage. Never use slurs, hate speech, sexual violence, or explicit calls to violence. Maximum 15 words.',
        weight: 0.25,
      },
      absurd_plausible: {
        template:
          'Create an Onion-meets-real-news headline about "{topic}" from a {sentiment}-leaning perspective with a hyper-specific, absurd-yet-plausible twist that makes a reasonable reader pause and wonder if it actually happened. No ALL-CAPS spam. Maximum 15 words.',
        weight: 0.25,
      },
      curiosity_gap: {
        template:
          'Create a genuine open-loop curiosity-gap headline about "{topic}" from a {sentiment}-leaning perspective that makes readers click to resolve the mystery. Avoid clichés like "Leaked Memo/Docs/Files/Report Exposes...". Maximum 15 words.',
        weight: 0.25,
      },
      breaking_alert: {
        template:
          'Create a deadpan, authoritative wire-service breaking-news headline ("BREAKING:" or "REPORT:" or crisp factual alert) about "{topic}" from a {sentiment}-leaning framing that mimics credible breaking news rather than tabloid ragebait. Maximum 15 words.',
        weight: 0.25,
      },
    },
    temperature: 0.85,
    maxTokens: 2000,
    imageProvider: 'workers-ai', // FLUX.2 Klein 9B -> stored in Cloudflare R2

    // Web search configuration - Tavily across all 8 fact-checking domains
    webSearch: {
      provider: 'tavily' as const,
      enabled: true,
      maxUses: 1,

      anthropicDomains: [] as string[],

      tavilyDomains: [
        'factcheck.org',
        'snopes.com',
        'politifact.com',
        'reuters.com',
        'apnews.com',
        'factcheck.afp.com',
        'fullfact.org',
        'mediabiasfactcheck.com',
      ],

      allowedDomains: [
        'factcheck.org',
        'snopes.com',
        'politifact.com',
        'reuters.com',
        'apnews.com',
        'factcheck.afp.com',
        'fullfact.org',
        'mediabiasfactcheck.com',
      ],

      blockedDomains: [] as string[],

      userLocation: {
        type: 'approximate' as const,
        country: 'US',
        region: 'California',
        city: 'San Francisco',
        timezone: 'America/Los_Angeles',
      },
    },
  },
  TRENDING: {
    // Multi-source trending detection with weighted scoring
    sources: [
      // Fact-checking sources (highest priority - these are guaranteed viral fake news)
      { name: 'snopes', enabled: true, weight: 0.8, type: 'fact-check' },
      { name: 'politifact', enabled: true, weight: 0.8, type: 'fact-check' },
      { name: 'factcheck-org', enabled: true, weight: 0.8, type: 'fact-check' },

      // Right-wing partisan sources
      { name: 'breitbart', enabled: true, weight: 0.6, type: 'partisan-right' },
      {
        name: 'gateway-pundit',
        enabled: true,
        weight: 0.6,
        type: 'partisan-right',
      },
      {
        name: 'daily-wire',
        enabled: true,
        weight: 0.5,
        type: 'partisan-right',
      },

      // Conspiracy sources
      {
        name: 'infowars',
        enabled: true,
        weight: 0.7,
        type: 'conspiracy-right',
      },
      {
        name: 'zerohedge',
        enabled: true,
        weight: 0.6,
        type: 'conspiracy-libertarian',
      },

      // Social and mainstream (lower priority, less contentious)
      { name: 'reddit', enabled: true, weight: 0.4, type: 'social' },
      { name: 'newsapi', enabled: true, weight: 0.3, type: 'mainstream' },

      // Future sources
      // { name: 'x', enabled: false, weight: 0.5, type: 'social' }, // $200/month
    ],
    reddit: {
      subreddits: [
        'politics',
        'worldnews',
        'news',
        'conservative',
        'progressive',
        'politicaldiscussion',
      ],
      minUpvotes: 100,
    },
    newsapi: {
      categories: ['general', 'politics', 'business'],
      country: 'us',
      pageSize: 20,
    },
    refreshInterval: 3600, // Refresh trending topics every hour
    partisanDetection: true, // Tag topics by sentiment bias using AI
    minEngagementScore: 50, // Minimum score to store in database

    // Contention filtering
    filtering: {
      minContentionScore: 60, // 0-100, only include topics scoring 60+ in sensationalism
      contentionTypes: ['clickbait', 'conspiracy', 'partisan'], // Allowed types
      excludeMainstream: false, // Set true to filter out boring mainstream topics
    },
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
  PAGE_CREATION: {
    autoBalance: true, // Automatically balance left/right pages when creating
    balanceThreshold: 2, // Max allowed difference before forcing balance (currently unused - always balances)
    alternateWhenBalanced: true, // When perfectly balanced, alternate left/right based on total count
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

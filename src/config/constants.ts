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
    // Active model for content generation
    activeModel: {
      provider: 'anthropic',
      model: 'claude-sonnet-4-5',
    },

    // Multi-model support with weighted selection for A/B testing (future use)
    models: [
      { provider: 'anthropic', model: 'claude-sonnet-4-5', weight: 0.6 },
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

    // Web search configuration - Multi-provider strategy for 100% coverage
    // See docs/web-search-compatibility.md for details
    webSearch: {
      provider: 'anthropic' as const, // Primary provider
      enabled: true,
      maxUses: 1,

      // Domain mapping based on test results
      // Anthropic: 5/8 domains (best quality, integrated with AI SDK)
      anthropicDomains: [
        'factcheck.org',
        'snopes.com',
        'politifact.com',
        'fullfact.org',
        'mediabiasfactcheck.com',
      ],

      // Tavily: 4/8 domains (fills gaps where Anthropic is blocked)
      tavilyDomains: ['reuters.com', 'apnews.com', 'factcheck.afp.com'],

      // Combined: 8/8 domains (100% coverage)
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

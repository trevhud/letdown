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
CREATE INDEX idx_generated_content_status ON generated_content(status);
CREATE INDEX idx_generated_content_slug ON generated_content(slug);
CREATE INDEX idx_facebook_pages_status ON facebook_pages(status);
CREATE INDEX idx_facebook_tokens_expires ON facebook_tokens(expires_at);
CREATE INDEX idx_posts_status ON posts(status);
CREATE INDEX idx_posts_platform ON posts(platform);
CREATE INDEX idx_posts_account_id ON posts(account_id);
CREATE INDEX idx_clicks_post_id ON clicks(post_id);
CREATE INDEX idx_clicks_clicked_at ON clicks(clicked_at DESC);
CREATE INDEX idx_clicks_utm_source ON clicks(utm_source);
CREATE INDEX idx_donations_stripe_session ON donations(stripe_session_id);

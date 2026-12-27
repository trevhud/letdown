-- Better Auth 1.7 tables (SQLite / Cloudflare D1)
-- Dates are ISO 8601 text everywhere. Booleans are 0 or 1.

CREATE TABLE IF NOT EXISTS "user" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL DEFAULT 0,
  "image" TEXT,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "session" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "expiresAt" TEXT NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "session_userId_idx" ON "session" ("userId");

CREATE TABLE IF NOT EXISTS "account" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" TEXT,
  "refreshTokenExpiresAt" TEXT,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS "account_userId_idx" ON "account" ("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "account_provider_idx" ON "account" ("providerId", "accountId");

CREATE TABLE IF NOT EXISTS "verification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification" ("identifier");

CREATE TABLE IF NOT EXISTS "rateLimit" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "key" TEXT NOT NULL UNIQUE,
  "count" INTEGER NOT NULL,
  "lastRequest" INTEGER NOT NULL
);

-- Letdown application tables

CREATE TABLE IF NOT EXISTS trending_topics (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  source TEXT NOT NULL,
  source_url TEXT,
  sentiment_bias TEXT CHECK (sentiment_bias IN ('left', 'right', 'neutral')),
  sentiment_score REAL DEFAULT 0,
  engagement_score INTEGER DEFAULT 0,
  contention_score INTEGER DEFAULT 0,
  contention_type TEXT CHECK (contention_type IN ('clickbait', 'conspiracy', 'partisan', 'mainstream', 'neutral')),
  is_debunked INTEGER DEFAULT 0,
  has_emotional_triggers INTEGER DEFAULT 0,
  has_absolutes INTEGER DEFAULT 0,
  has_us_vs_them INTEGER DEFAULT 0,
  fetched_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_trending_topics_source ON trending_topics(source);
CREATE INDEX IF NOT EXISTS idx_trending_topics_sentiment ON trending_topics(sentiment_bias);
CREATE INDEX IF NOT EXISTS idx_trending_topics_fetched_at ON trending_topics(fetched_at DESC);
CREATE INDEX IF NOT EXISTS idx_trending_topics_contention_score ON trending_topics(contention_score);
CREATE INDEX IF NOT EXISTS idx_trending_topics_source_url ON trending_topics(source_url);

CREATE TABLE IF NOT EXISTS generated_content (
  id TEXT PRIMARY KEY,
  topic_id TEXT REFERENCES trending_topics(id) ON DELETE SET NULL,
  headline TEXT NOT NULL,
  slug TEXT UNIQUE,
  image_url TEXT,
  replicate_url TEXT,
  image_source TEXT CHECK (image_source IN ('wikimedia', 'replicate', 'stock', 'manual')),
  image_license TEXT,
  image_attribution TEXT,
  image_license_url TEXT,
  person_mentioned TEXT,
  sentiment TEXT NOT NULL CHECK (sentiment IN ('left', 'right', 'neutral')),
  explainer_text TEXT,
  manipulation_tactics TEXT, -- JSON array of strings
  sources TEXT, -- JSON array of {title, url, credibility}
  source_url TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'published')),
  reviewed_at TEXT,
  reviewed_by TEXT,
  ai_model TEXT,
  ai_provider TEXT,
  ai_temperature REAL,
  prompt_variant TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_generated_content_status ON generated_content(status);
CREATE INDEX IF NOT EXISTS idx_generated_content_slug ON generated_content(slug);
CREATE INDEX IF NOT EXISTS idx_generated_content_created_at ON generated_content(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_generated_content_source_url ON generated_content(source_url);

CREATE TABLE IF NOT EXISTS facebook_pages (
  id TEXT PRIMARY KEY,
  page_id TEXT UNIQUE NOT NULL,
  page_name TEXT NOT NULL,
  access_token TEXT NOT NULL,
  token_expires_at TEXT,
  category TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'banned', 'rate_limited', 'disabled')),
  posts_count INTEGER DEFAULT 0,
  posts_today INTEGER DEFAULT 0,
  last_post_at TEXT,
  sentiment_bias TEXT CHECK (sentiment_bias IN ('left', 'right')),
  paired_page_id TEXT REFERENCES facebook_pages(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_facebook_pages_status ON facebook_pages(status);
CREATE INDEX IF NOT EXISTS idx_facebook_pages_sentiment_bias ON facebook_pages(sentiment_bias);

CREATE TABLE IF NOT EXISTS facebook_tokens (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL REFERENCES facebook_pages(page_id) ON DELETE CASCADE,
  access_token TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_refreshed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'expiring', 'expired'))
);
CREATE INDEX IF NOT EXISTS idx_facebook_tokens_expires ON facebook_tokens(expires_at);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  content_id TEXT REFERENCES generated_content(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('facebook', 'x', 'instagram', 'threads', 'linkedin', 'bluesky')),
  account_id TEXT,
  account_name TEXT NOT NULL,
  page_id TEXT REFERENCES facebook_pages(page_id) ON DELETE SET NULL,
  platform_post_id TEXT,
  post_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'posted', 'failed')),
  utm_source TEXT,
  utm_account TEXT,
  utm_model TEXT,
  utm_variant TEXT,
  posted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status);
CREATE INDEX IF NOT EXISTS idx_posts_platform ON posts(platform);
CREATE INDEX IF NOT EXISTS idx_posts_account_id ON posts(account_id);
CREATE INDEX IF NOT EXISTS idx_posts_content_id ON posts(content_id);

CREATE TABLE IF NOT EXISTS clicks (
  id TEXT PRIMARY KEY,
  post_id TEXT REFERENCES posts(id) ON DELETE CASCADE,
  clicked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  user_agent TEXT,
  referrer TEXT,
  session_id TEXT NOT NULL,
  utm_source TEXT,
  utm_account TEXT,
  utm_model TEXT,
  utm_variant TEXT,
  time_on_page INTEGER,
  scroll_depth INTEGER
);
CREATE INDEX IF NOT EXISTS idx_clicks_post_id ON clicks(post_id);
CREATE INDEX IF NOT EXISTS idx_clicks_clicked_at ON clicks(clicked_at DESC);
CREATE INDEX IF NOT EXISTS idx_clicks_utm_source ON clicks(utm_source);
CREATE INDEX IF NOT EXISTS idx_clicks_session_id ON clicks(session_id);

CREATE TABLE IF NOT EXISTS engagements (
  id TEXT PRIMARY KEY,
  post_id TEXT REFERENCES posts(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('share', 'comment', 'like')),
  platform_data TEXT, -- JSON
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_engagements_post_id ON engagements(post_id);

CREATE TABLE IF NOT EXISTS donations (
  id TEXT PRIMARY KEY,
  post_id TEXT REFERENCES posts(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  stripe_session_id TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
  donor_email TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_donations_stripe_session ON donations(stripe_session_id);

CREATE TABLE IF NOT EXISTS config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL, -- JSON
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS automation_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS account_rotation_state (
  platform TEXT PRIMARY KEY,
  current_index INTEGER DEFAULT 0,
  last_used_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS dry_run_posts (
  id TEXT PRIMARY KEY,
  content_id TEXT REFERENCES generated_content(id) ON DELETE SET NULL,
  platform TEXT NOT NULL,
  account_name TEXT NOT NULL,
  preview_data TEXT, -- JSON
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS automation_schedules (
  id TEXT PRIMARY KEY,
  job_name TEXT UNIQUE NOT NULL,
  enabled INTEGER DEFAULT 0,
  cron_schedule TEXT,
  jitter_enabled INTEGER DEFAULT 1,
  jitter_min_seconds INTEGER DEFAULT -300,
  jitter_max_seconds INTEGER DEFAULT 300,
  batch_size INTEGER DEFAULT 5,
  last_run_at TEXT,
  next_run_at TEXT,
  schedule_times TEXT, -- JSON array of {hour, minute, days_of_week}
  total_runs INTEGER DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_automation_schedules_job_name ON automation_schedules(job_name);
CREATE INDEX IF NOT EXISTS idx_automation_schedules_enabled ON automation_schedules(enabled);

CREATE TABLE IF NOT EXISTS content_generation_queue (
  id TEXT PRIMARY KEY,
  topic_id TEXT REFERENCES trending_topics(id) ON DELETE SET NULL,
  topic TEXT NOT NULL,
  sentiment TEXT NOT NULL CHECK (sentiment IN ('left', 'right', 'neutral')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  priority INTEGER DEFAULT 0,
  attempts INTEGER DEFAULT 0,
  max_attempts INTEGER DEFAULT 3,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  started_at TEXT,
  completed_at TEXT,
  result TEXT -- JSON
);
CREATE INDEX IF NOT EXISTS idx_queue_status_priority ON content_generation_queue(status, priority DESC, created_at);
CREATE INDEX IF NOT EXISTS idx_queue_created_at ON content_generation_queue(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_queue_topic_id ON content_generation_queue(topic_id);

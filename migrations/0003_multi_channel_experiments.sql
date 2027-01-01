-- Multi-channel distribution (Bluesky, Threads) + Facebook Warm-Up Cohort A/B Test

ALTER TABLE facebook_pages ADD COLUMN cohort TEXT DEFAULT 'link_only';
ALTER TABLE facebook_pages ADD COLUMN last_warmup_at TEXT;
CREATE INDEX IF NOT EXISTS idx_facebook_pages_cohort ON facebook_pages(cohort);

-- Split existing active Facebook pages 50/50 into 'warmup' vs 'link_only' control
UPDATE facebook_pages
SET cohort = 'warmup'
WHERE id IN (
  SELECT id
  FROM facebook_pages
  WHERE status = 'active'
  ORDER BY created_at ASC, id ASC
  LIMIT (SELECT MAX(1, COUNT(*) / 2) FROM facebook_pages WHERE status = 'active')
);

-- Multi-account configuration for Bluesky, Threads, and future channels
CREATE TABLE IF NOT EXISTS social_accounts (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('bluesky', 'threads', 'x', 'linkedin')),
  account_name TEXT NOT NULL,
  handle TEXT NOT NULL,
  credentials TEXT NOT NULL,
  sentiment_bias TEXT CHECK (sentiment_bias IN ('left', 'right')),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  posts_count INTEGER DEFAULT 0,
  last_post_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE(platform, handle)
);
CREATE INDEX IF NOT EXISTS idx_social_accounts_platform_status
  ON social_accounts(platform, status);

-- Seed twice-daily native warm-up post schedule for the Facebook 'warmup' cohort (10 AM & 5 PM ET)
INSERT OR IGNORE INTO automation_schedules (
  id,
  job_name,
  enabled,
  cron_schedule,
  jitter_enabled,
  batch_size,
  schedule_times,
  updated_at
) VALUES (
  'sched-fb-warmup',
  'fb_warmup',
  1,
  '0 14,21 * * *',
  1,
  5,
  '[{"hour":14,"minute":0,"days_of_week":[0,1,2,3,4,5,6]},{"hour":21,"minute":0,"days_of_week":[0,1,2,3,4,5,6]}]',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
);

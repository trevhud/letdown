-- Add post_format ('link' vs 'carousel') to posts and enable 'instagram' in social_accounts

ALTER TABLE posts ADD COLUMN post_format TEXT DEFAULT 'link';
CREATE INDEX IF NOT EXISTS idx_posts_format ON posts(post_format);

-- social_accounts is newly created and empty; recreate with 'instagram' in the platform CHECK constraint
DROP TABLE IF EXISTS social_accounts;
CREATE TABLE IF NOT EXISTS social_accounts (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('bluesky', 'threads', 'instagram', 'x', 'linkedin')),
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

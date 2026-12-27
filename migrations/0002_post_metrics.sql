-- Add Facebook post performance metrics for impression & CTR tracking
ALTER TABLE posts ADD COLUMN impressions INTEGER DEFAULT 0;
ALTER TABLE posts ADD COLUMN fb_clicks INTEGER DEFAULT 0;
ALTER TABLE posts ADD COLUMN reactions INTEGER DEFAULT 0;
ALTER TABLE posts ADD COLUMN comments INTEGER DEFAULT 0;
ALTER TABLE posts ADD COLUMN shares INTEGER DEFAULT 0;
ALTER TABLE posts ADD COLUMN metrics_synced_at TEXT;

CREATE INDEX IF NOT EXISTS idx_posts_utm_variant ON posts(utm_variant);
CREATE INDEX IF NOT EXISTS idx_posts_posted_at ON posts(posted_at DESC);

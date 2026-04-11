-- Add contention tracking columns to trending_topics table
-- This enables filtering topics by sensationalism level

ALTER TABLE trending_topics
ADD COLUMN IF NOT EXISTS contention_score INTEGER DEFAULT 0 CHECK (contention_score >= 0 AND contention_score <= 100),
ADD COLUMN IF NOT EXISTS contention_type TEXT CHECK (contention_type IN ('clickbait', 'conspiracy', 'partisan', 'mainstream', 'neutral')),
ADD COLUMN IF NOT EXISTS is_debunked BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS has_emotional_triggers BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS has_absolutes BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS has_us_vs_them BOOLEAN DEFAULT FALSE;

-- Add comment for documentation
COMMENT ON COLUMN trending_topics.contention_score IS 'How contentious/sensational is this topic? 0=boring, 100=extremely provocative';
COMMENT ON COLUMN trending_topics.contention_type IS 'Type of contention: clickbait, conspiracy, partisan, mainstream, or neutral';
COMMENT ON COLUMN trending_topics.is_debunked IS 'Was this topic sourced from a fact-checking site (Snopes, PolitiFact, FactCheck.org)?';
COMMENT ON COLUMN trending_topics.has_emotional_triggers IS 'Does it use emotional language (OUTRAGE, SHOCKING, etc)?';
COMMENT ON COLUMN trending_topics.has_absolutes IS 'Does it use absolutes (ALWAYS, NEVER, EVERYONE, NO ONE)?';
COMMENT ON COLUMN trending_topics.has_us_vs_them IS 'Does it create us-vs-them framing?';

-- Create index on contention_score for faster filtering
CREATE INDEX IF NOT EXISTS idx_trending_topics_contention_score ON trending_topics(contention_score);
CREATE INDEX IF NOT EXISTS idx_trending_topics_contention_type ON trending_topics(contention_type);
CREATE INDEX IF NOT EXISTS idx_trending_topics_is_debunked ON trending_topics(is_debunked);

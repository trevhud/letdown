-- Add source_url to trending_topics table
-- This stores the original article URL from RSS feeds, APIs, etc.
ALTER TABLE trending_topics
ADD COLUMN source_url TEXT;

-- Add source_url to generated_content table
-- This preserves the link to the real story throughout the content pipeline
ALTER TABLE generated_content
ADD COLUMN source_url TEXT;

-- Add index for faster lookups
CREATE INDEX idx_trending_topics_source_url ON trending_topics(source_url);
CREATE INDEX idx_generated_content_source_url ON generated_content(source_url);

-- Add comment for documentation
COMMENT ON COLUMN trending_topics.source_url IS 'URL of the original article/story that this trending topic came from';
COMMENT ON COLUMN generated_content.source_url IS 'URL of the original story that inspired this generated content (inherited from trending_topics)';

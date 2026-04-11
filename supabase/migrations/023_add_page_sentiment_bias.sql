-- Add sentiment_bias column to facebook_pages table
-- This allows routing content to pages matching its political sentiment for better engagement

ALTER TABLE facebook_pages
ADD COLUMN sentiment_bias TEXT CHECK (sentiment_bias IN ('left', 'right'));

-- Add index for efficient querying by sentiment
CREATE INDEX idx_facebook_pages_sentiment_bias ON facebook_pages(sentiment_bias);

-- Add paired_page_id to track left/right page pairs (useful for analytics)
ALTER TABLE facebook_pages
ADD COLUMN paired_page_id UUID REFERENCES facebook_pages(id) ON DELETE SET NULL;

-- Add index for paired page lookups
CREATE INDEX idx_facebook_pages_paired_page_id ON facebook_pages(paired_page_id);

-- Update existing pages to NULL (will be manually tagged or phased out)
-- No UPDATE statement needed - new column defaults to NULL

COMMENT ON COLUMN facebook_pages.sentiment_bias IS 'Political sentiment of page content (left/right). Used to route content to matching pages for better engagement and algorithmic performance.';
COMMENT ON COLUMN facebook_pages.paired_page_id IS 'Optional reference to the paired page with opposite sentiment. E.g., left page points to its right counterpart.';

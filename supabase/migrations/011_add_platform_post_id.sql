-- Add platform_post_id field to posts table
-- This stores the external post ID from the social platform (e.g., Facebook post ID)
-- Also track which Facebook page was used for posting (needed for deletion)

ALTER TABLE posts ADD COLUMN platform_post_id TEXT;
ALTER TABLE posts ADD COLUMN page_id TEXT REFERENCES facebook_pages(page_id) ON DELETE SET NULL;

-- Add indexes for faster lookups
CREATE INDEX idx_posts_platform_post_id ON posts(platform_post_id);
CREATE INDEX idx_posts_page_id ON posts(page_id);

-- Add comments for documentation
COMMENT ON COLUMN posts.platform_post_id IS 'External post ID from social platform (e.g., {page-id}_{post-id} for Facebook)';
COMMENT ON COLUMN posts.page_id IS 'Facebook page_id used for posting (needed to get access token for deletion)';

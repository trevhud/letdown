-- Enable Row Level Security (RLS) on all tables
-- This migration secures the database by:
-- 1. Protecting sensitive data (Facebook tokens, donations)
-- 2. Hiding unpublished content from public
-- 3. Preventing unauthorized data modification
-- 4. Allowing click tracking for analytics

-- Helper function to check if current user is an admin
-- This is prepared for future authentication implementation
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  -- For now, only service_role can be "admin"
  -- When Supabase Auth is added, check: auth.jwt() ->> 'role' = 'admin'
  RETURN current_setting('request.jwt.claims', true)::json->>'role' = 'service_role';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- TRENDING TOPICS
-- Public: Read-only access to see what's trending
-- Admin: Full access via service role (bypasses RLS)
-- ============================================================================
ALTER TABLE trending_topics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public users can view trending topics"
  ON trending_topics
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- ============================================================================
-- GENERATED CONTENT
-- Public: Can only view published content (status = 'published')
-- Admin: Full access via service role
-- ============================================================================
ALTER TABLE generated_content ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public users can view published content"
  ON generated_content
  FOR SELECT
  TO anon, authenticated
  USING (status = 'published');

-- ============================================================================
-- FACEBOOK PAGES
-- Contains sensitive access tokens - NO public access
-- Admin: Full access via service role only
-- ============================================================================
ALTER TABLE facebook_pages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "No public access to Facebook pages"
  ON facebook_pages
  FOR ALL
  TO anon, authenticated
  USING (false);

-- ============================================================================
-- FACEBOOK TOKENS
-- Contains sensitive tokens - NO public access
-- Admin: Full access via service role only
-- ============================================================================
ALTER TABLE facebook_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "No public access to Facebook tokens"
  ON facebook_tokens
  FOR ALL
  TO anon, authenticated
  USING (false);

-- ============================================================================
-- POSTS
-- Public: Read-only access to posted content
-- Admin: Full access via service role
-- ============================================================================
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public users can view posted content"
  ON posts
  FOR SELECT
  TO anon, authenticated
  USING (status = 'posted');

-- ============================================================================
-- CLICKS
-- Public: Can INSERT for analytics tracking
-- Public: Cannot read (protects privacy)
-- Admin: Full access via service role
-- ============================================================================
ALTER TABLE clicks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public users can record clicks"
  ON clicks
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "No public read access to clicks"
  ON clicks
  FOR SELECT
  TO anon, authenticated
  USING (false);

-- ============================================================================
-- ENGAGEMENTS
-- Public: Read-only to see engagement counts
-- Admin: Full access via service role
-- ============================================================================
ALTER TABLE engagements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public users can view engagements"
  ON engagements
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- ============================================================================
-- DONATIONS
-- Contains personal data (emails) - NO public access
-- Admin: Full access via service role only
-- ============================================================================
ALTER TABLE donations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "No public access to donations"
  ON donations
  FOR ALL
  TO anon, authenticated
  USING (false);

-- ============================================================================
-- CONFIG
-- Internal configuration - NO public access
-- Admin: Full access via service role only
-- ============================================================================
ALTER TABLE config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "No public access to config"
  ON config
  FOR ALL
  TO anon, authenticated
  USING (false);

-- ============================================================================
-- ACCOUNT ROTATION STATE
-- Internal state management - NO public access
-- Admin: Full access via service role only
-- ============================================================================
ALTER TABLE account_rotation_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "No public access to account rotation state"
  ON account_rotation_state
  FOR ALL
  TO anon, authenticated
  USING (false);

-- ============================================================================
-- DRY RUN POSTS
-- Testing/preview data - NO public access
-- Admin: Full access via service role only
-- ============================================================================
ALTER TABLE dry_run_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "No public access to dry run posts"
  ON dry_run_posts
  FOR ALL
  TO anon, authenticated
  USING (false);

-- ============================================================================
-- COMMENTS AND NOTES
-- ============================================================================

-- RLS is now enabled on all tables with appropriate policies:
--
-- PUBLIC ACCESS (anon/authenticated users):
-- ✅ trending_topics - read-only
-- ✅ generated_content - read-only for published content (status='published')
-- ✅ posts - read-only for posted content (status='posted')
-- ✅ engagements - read-only
-- ✅ clicks - insert-only (for tracking), no read access
--
-- NO PUBLIC ACCESS (service_role only):
-- ✅ facebook_pages - contains sensitive access tokens
-- ✅ facebook_tokens - contains sensitive tokens
-- ✅ donations - contains personal donor data
-- ✅ config - internal configuration
-- ✅ account_rotation_state - internal state
-- ✅ dry_run_posts - testing data
--
-- SERVICE ROLE (supabaseAdmin):
-- ✅ Full access to all tables (bypasses RLS automatically)
--
-- FUTURE AUTH INTEGRATION:
-- When Supabase Auth is added with admin roles:
-- 1. Update is_admin() function to check: auth.jwt() ->> 'role' = 'admin'
-- 2. Add admin-specific policies using is_admin() where needed
-- 3. No changes to existing policies required

-- Allow authenticated users to view all content (including pending/draft)
-- This enables preview functionality for logged-in users
CREATE POLICY "Authenticated users can view all content"
  ON generated_content
  FOR SELECT
  TO authenticated
  USING (true);

-- Drop the old policy that restricted authenticated users to published only
DROP POLICY "Public users can view published content" ON generated_content;

-- Re-create the policy but only for anonymous users
CREATE POLICY "Anonymous users can view published content"
  ON generated_content
  FOR SELECT
  TO anon
  USING (status = 'published');

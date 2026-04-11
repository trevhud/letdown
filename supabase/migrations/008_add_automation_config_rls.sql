-- Enable RLS on automation_config table
ALTER TABLE automation_config ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to read config (needed for dashboard)
CREATE POLICY "Allow authenticated to read config"
  ON automation_config
  FOR SELECT
  TO authenticated
  USING (true);

-- Allow authenticated users to update config (admin check done in API)
CREATE POLICY "Allow authenticated to update config"
  ON automation_config
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

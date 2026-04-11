-- Automation schedule configuration table
CREATE TABLE automation_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name TEXT UNIQUE NOT NULL, -- 'autopost', 'facebook_page_creation'
  enabled BOOLEAN DEFAULT false,
  cron_schedule TEXT NOT NULL, -- '0 20 * * *' format
  jitter_enabled BOOLEAN DEFAULT true,
  jitter_min_seconds INTEGER DEFAULT -300, -- Up to 5 min before
  jitter_max_seconds INTEGER DEFAULT 300,  -- Up to 5 min after
  batch_size INTEGER DEFAULT 5,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ, -- Calculated field for display
  total_runs INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  updated_by TEXT
);

-- Insert default schedules
INSERT INTO automation_schedules (job_name, enabled, cron_schedule, batch_size) VALUES
  ('autopost', false, '0 20 * * *', 5), -- Daily at 8pm UTC
  ('facebook_page_creation', false, '0 2 * * 0', 3); -- Sunday 2am UTC, create 3 pages

-- Index for lookups
CREATE INDEX idx_automation_schedules_job_name ON automation_schedules(job_name);
CREATE INDEX idx_automation_schedules_enabled ON automation_schedules(enabled);

-- Function to update pg_cron schedule
CREATE OR REPLACE FUNCTION update_cron_schedule(
  p_job_name TEXT,
  p_cron_schedule TEXT,
  p_enabled BOOLEAN
) RETURNS VOID AS $$
BEGIN
  -- Unschedule existing job if it exists
  PERFORM cron.unschedule(p_job_name);

  -- Schedule new job if enabled
  IF p_enabled THEN
    PERFORM cron.schedule(
      p_job_name,
      p_cron_schedule,
      format('SELECT automation.run_job(%L)', p_job_name)
    );
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Schema for automation job execution
CREATE SCHEMA IF NOT EXISTS automation;

-- Function that pg_cron calls to execute jobs
CREATE OR REPLACE FUNCTION automation.run_job(p_job_name TEXT)
RETURNS VOID AS $$
DECLARE
  v_schedule RECORD;
  v_jitter_seconds INTEGER;
  v_edge_function_url TEXT;
  v_anon_key TEXT;
BEGIN
  -- Get schedule configuration
  SELECT * INTO v_schedule
  FROM automation_schedules
  WHERE job_name = p_job_name AND enabled = true;

  IF NOT FOUND THEN
    RAISE NOTICE 'Job % not found or not enabled', p_job_name;
    RETURN;
  END IF;

  -- Apply jitter if enabled
  IF v_schedule.jitter_enabled THEN
    v_jitter_seconds := floor(
      random() * (v_schedule.jitter_max_seconds - v_schedule.jitter_min_seconds)
      + v_schedule.jitter_min_seconds
    )::INTEGER;

    IF v_jitter_seconds > 0 THEN
      PERFORM pg_sleep(v_jitter_seconds);
    END IF;
  END IF;

  -- Get Supabase project URL and anon key from env
  -- Note: These need to be set as Supabase secrets
  v_edge_function_url := current_setting('app.settings.supabase_url', true) || '/functions/v1/' || p_job_name;
  v_anon_key := current_setting('app.settings.anon_key', true);

  -- Call Edge Function via pg_net
  PERFORM net.http_post(
    url := v_edge_function_url,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || v_anon_key,
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object(
      'batch_size', v_schedule.batch_size,
      'triggered_by', 'pg_cron',
      'job_name', p_job_name
    )
  );

  -- Update last run timestamp and counter
  UPDATE automation_schedules
  SET
    last_run_at = NOW(),
    total_runs = total_runs + 1
  WHERE job_name = p_job_name;

EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Error running job %: %', p_job_name, SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT USAGE ON SCHEMA automation TO postgres, authenticated;
GRANT EXECUTE ON FUNCTION automation.run_job(TEXT) TO postgres;
GRANT EXECUTE ON FUNCTION update_cron_schedule(TEXT, TEXT, BOOLEAN) TO authenticated;

-- RLS policies for automation_schedules
ALTER TABLE automation_schedules ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to read schedules
CREATE POLICY "Allow authenticated to read schedules"
  ON automation_schedules
  FOR SELECT
  TO authenticated
  USING (true);

-- Allow authenticated users to update schedules (admin check done in API)
CREATE POLICY "Allow authenticated to update schedules"
  ON automation_schedules
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

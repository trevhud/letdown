-- Store automation configuration in a table
CREATE TABLE IF NOT EXISTS automation_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default configuration
INSERT INTO automation_config (key, value) VALUES
  ('nextjs_url', 'https://let-down.org'),
  ('api_secret', 'CHANGE_ME_IN_PRODUCTION')
ON CONFLICT (key) DO NOTHING;

-- Grant access
GRANT SELECT ON automation_config TO postgres;

-- Update automation.run_job function to call NextJS API routes instead of Edge Functions
CREATE OR REPLACE FUNCTION automation.run_job(p_job_name TEXT)
RETURNS VOID AS $$
DECLARE
  v_schedule RECORD;
  v_jitter_seconds INTEGER;
  v_api_url TEXT;
  v_api_secret TEXT;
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

  -- Get NextJS production URL and API secret from config table
  SELECT value INTO v_api_url FROM automation_config WHERE key = 'nextjs_url';
  SELECT value INTO v_api_secret FROM automation_config WHERE key = 'api_secret';

  -- Build API endpoint URL based on job name
  IF p_job_name = 'autopost' THEN
    v_api_url := v_api_url || '/api/automation/jobs/autopost';
  ELSIF p_job_name = 'facebook_page_creation' THEN
    v_api_url := v_api_url || '/api/automation/jobs/facebook-pages';
  ELSE
    RAISE WARNING 'Unknown job name: %', p_job_name;
    RETURN;
  END IF;

  -- Call NextJS API route via pg_net
  PERFORM net.http_post(
    url := v_api_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-api-secret', COALESCE(v_api_secret, '')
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

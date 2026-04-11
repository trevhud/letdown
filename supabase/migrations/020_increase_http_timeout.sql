-- Increase HTTP timeout for automation jobs
-- pg_net default is 2 seconds, which is too short for content generation and trending fetch

CREATE OR REPLACE FUNCTION automation.run_job(p_job_name TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, automation
AS $$
DECLARE
  v_schedule RECORD;
  v_jitter_seconds INTEGER;
  v_api_url TEXT;
  v_api_secret TEXT;
  v_timeout_ms INTEGER;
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

  -- Build API endpoint URL and set appropriate timeout based on job name
  IF p_job_name = 'autopost' THEN
    v_api_url := v_api_url || '/api/automation/jobs/autopost';
    v_timeout_ms := 30000; -- 30 seconds for posting
  ELSIF p_job_name = 'facebook_page_creation' THEN
    v_api_url := v_api_url || '/api/automation/jobs/facebook-pages';
    v_timeout_ms := 60000; -- 1 minute for page creation
  ELSIF p_job_name = 'trending_fetch' THEN
    v_api_url := v_api_url || '/api/trending/fetch';
    v_timeout_ms := 300000; -- 5 minutes for fetching from multiple sources
  ELSIF p_job_name = 'content_generation' THEN
    v_api_url := v_api_url || '/api/automation/jobs/content-generation';
    v_timeout_ms := 30000; -- 30 seconds for queueing (should be fast)
  ELSIF p_job_name = 'process_queue' THEN
    v_api_url := v_api_url || '/api/automation/jobs/process-queue-item';
    v_timeout_ms := 300000; -- 5 minutes for AI generation + image generation
  ELSE
    RAISE WARNING 'Unknown job name: %', p_job_name;
    RETURN;
  END IF;

  -- Call NextJS API route via pg_net with custom timeout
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
    ),
    timeout_milliseconds := v_timeout_ms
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
$$;

COMMENT ON FUNCTION automation.run_job(TEXT) IS
'Executes automation jobs with custom timeouts: trending_fetch (5min), process_queue (5min), content_generation (30s), autopost (30s), facebook_page_creation (1min). Reads URL and secret from automation_config. Called by pg_cron.';

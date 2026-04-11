-- Update pg_cron to call Edge Function directly for queue processing
-- This bypasses Netlify's 26s timeout by calling Supabase Edge Function (150s timeout)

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
  v_supabase_url TEXT;
  v_supabase_anon_key TEXT;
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

  -- Get configuration from automation_config table
  SELECT value INTO v_api_url FROM automation_config WHERE key = 'nextjs_url';
  SELECT value INTO v_api_secret FROM automation_config WHERE key = 'api_secret';
  SELECT value INTO v_supabase_url FROM automation_config WHERE key = 'supabase_url';
  SELECT value INTO v_supabase_anon_key FROM automation_config WHERE key = 'supabase_anon_key';

  -- For process_queue job, call Edge Function directly to bypass Netlify timeout
  IF p_job_name = 'process_queue' THEN
    -- Get Supabase configuration (fallback to automation_config table)
    IF v_supabase_url IS NULL THEN
      RAISE EXCEPTION 'supabase_url not configured in automation_config table. Please add it manually.';
    END IF;

    IF v_supabase_anon_key IS NULL THEN
      RAISE EXCEPTION 'supabase_anon_key not configured in automation_config table. Please add it manually.';
    END IF;

    v_api_url := v_supabase_url || '/functions/v1/process-queue-item';
    v_timeout_ms := 150000; -- 150 seconds (Edge Function limit)

    -- Call Edge Function with anon key
    PERFORM net.http_post(
      url := v_api_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_supabase_anon_key,
        'x-api-secret', COALESCE(v_api_secret, '')
      ),
      body := jsonb_build_object(
        'triggered_by', 'pg_cron',
        'job_name', p_job_name
      ),
      timeout_milliseconds := v_timeout_ms
    );

  -- All other jobs continue to call Netlify endpoints
  ELSE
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
  END IF;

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
'Executes automation jobs. process_queue calls Edge Function directly (150s timeout, bypasses Netlify). Other jobs call Netlify endpoints with custom timeouts.';

-- Note: supabase_url and supabase_anon_key must be configured in automation_config table manually

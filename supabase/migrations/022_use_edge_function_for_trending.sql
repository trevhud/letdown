-- Update automation.run_job to call Supabase Edge Function for trending_fetch
-- This avoids Netlify's 26-second timeout by using Supabase's 10-minute timeout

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

  -- Get config from automation_config table
  SELECT value INTO v_api_url FROM automation_config WHERE key = 'nextjs_url';
  SELECT value INTO v_api_secret FROM automation_config WHERE key = 'api_secret';
  SELECT value INTO v_supabase_url FROM automation_config WHERE key = 'supabase_url';
  SELECT value INTO v_supabase_anon_key FROM automation_config WHERE key = 'supabase_anon_key';

  -- Build URL based on job name
  -- trending_fetch uses Supabase Edge Function (10min timeout)
  -- All other jobs use NextJS API routes (26sec timeout)
  IF p_job_name = 'trending_fetch' THEN
    -- Call Supabase Edge Function
    v_api_url := v_supabase_url || '/functions/v1/trending-fetch';

    PERFORM net.http_post(
      url := v_api_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || COALESCE(v_supabase_anon_key, ''),
        'x-api-secret', COALESCE(v_api_secret, '')
      ),
      body := jsonb_build_object(
        'batch_size', v_schedule.batch_size,
        'triggered_by', 'pg_cron',
        'job_name', p_job_name
      )
    );
  ELSIF p_job_name = 'autopost' THEN
    v_api_url := v_api_url || '/api/automation/jobs/autopost';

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
  ELSIF p_job_name = 'facebook_page_creation' THEN
    v_api_url := v_api_url || '/api/automation/jobs/facebook-pages';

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
  ELSIF p_job_name = 'content_generation' THEN
    v_api_url := v_api_url || '/api/automation/jobs/content-generation';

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
  ELSIF p_job_name = 'process_queue' THEN
    -- Use Edge Function for queue processing (better timeout)
    v_api_url := v_supabase_url || '/functions/v1/process-queue-item';

    PERFORM net.http_post(
      url := v_api_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || COALESCE(v_supabase_anon_key, ''),
        'x-api-secret', COALESCE(v_api_secret, '')
      ),
      body := jsonb_build_object(
        'batch_size', v_schedule.batch_size,
        'triggered_by', 'pg_cron',
        'job_name', p_job_name
      )
    );
  ELSE
    RAISE WARNING 'Unknown job name: %', p_job_name;
    RETURN;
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
'Executes automation jobs with jitter support. trending_fetch and process_queue use Supabase Edge Functions (10min timeout). Other jobs use NextJS API routes (26sec timeout). Called by pg_cron.';

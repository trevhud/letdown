-- Add trending fetch to automation schedules
-- This job runs hourly to fetch and store trending topics from all sources

-- Update automation.run_job to support trending_fetch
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
  ELSIF p_job_name = 'trending_fetch' THEN
    v_api_url := v_api_url || '/api/trending/fetch';
  ELSIF p_job_name = 'content_generation' THEN
    v_api_url := v_api_url || '/api/automation/jobs/content-generation';
  ELSIF p_job_name = 'process_queue' THEN
    v_api_url := v_api_url || '/api/automation/jobs/process-queue-item';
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
$$;

-- Add the trending fetch schedule
INSERT INTO automation_schedules (job_name, enabled, cron_schedule, batch_size, schedule_times, jitter_enabled, jitter_min_seconds, jitter_max_seconds)
VALUES (
  'trending_fetch',
  false, -- Disabled by default - enable after testing
  '0 * * * *', -- Every hour
  50, -- Fetch up to 50 topics per source
  ARRAY[
    -- Run at the top of every hour, every day
    ROW(0, 0, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 1, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 2, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 3, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 4, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 5, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 6, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 7, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 8, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 9, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 10, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 11, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 12, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 13, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 14, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 15, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 16, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 17, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 18, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 19, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 20, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 21, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 22, ARRAY[0,1,2,3,4,5,6])::schedule_time,
    ROW(0, 23, ARRAY[0,1,2,3,4,5,6])::schedule_time
  ]::schedule_time[],
  false, -- No jitter for hourly fetch - run precisely on the hour
  0,
  0
)
ON CONFLICT (job_name) DO NOTHING;

COMMENT ON FUNCTION automation.run_job(TEXT) IS
'Executes automation jobs (trending_fetch, content_generation, process_queue, autopost, facebook_page_creation) with jitter support. Reads URL and secret from automation_config table. Called by pg_cron.';

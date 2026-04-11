-- Fix permissions for cron schedule management
-- The update_cron_schedule function needs elevated privileges to modify pg_cron

-- Grant necessary permissions to the function owner
GRANT USAGE ON SCHEMA cron TO postgres;
GRANT ALL ON ALL TABLES IN SCHEMA cron TO postgres;

-- Recreate the update_cron_schedule function with SECURITY DEFINER
-- This allows it to run with the privileges of the function owner (postgres)
CREATE OR REPLACE FUNCTION update_cron_schedule(
  p_job_name TEXT,
  p_schedule_times schedule_time[],
  p_enabled BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER -- Run with function owner's privileges
SET search_path = public, cron -- Explicitly set search path for security
AS $$
DECLARE
  v_schedule schedule_time;
  v_sub_job_name TEXT;
  v_cron_schedule TEXT;
  v_idx INTEGER;
  v_function_url TEXT;
  v_anon_key TEXT;
BEGIN
  -- Get Supabase project URL and anon key from settings
  BEGIN
    v_function_url := current_setting('app.settings.supabase_url', true) || '/functions/v1/automation/jobs/' || p_job_name;
    v_anon_key := current_setting('app.settings.anon_key', true);
  EXCEPTION WHEN OTHERS THEN
    -- Settings not configured, use placeholder (API route will handle auth)
    v_function_url := 'http://localhost:3000/api/automation/jobs/' || p_job_name;
    v_anon_key := 'placeholder';
  END;

  -- First, unschedule all existing sub-jobs for this job
  -- Sub-jobs are named: {job_name}_1, {job_name}_2, etc.
  FOR v_idx IN 1..10 LOOP  -- Support up to 10 schedules per job
    v_sub_job_name := p_job_name || '_' || v_idx;
    BEGIN
      PERFORM cron.unschedule(v_sub_job_name);
    EXCEPTION WHEN OTHERS THEN
      -- Job doesn't exist, that's fine
      NULL;
    END;
  END LOOP;

  -- Schedule new jobs if enabled
  IF p_enabled AND p_schedule_times IS NOT NULL THEN
    v_idx := 1;
    FOREACH v_schedule IN ARRAY p_schedule_times LOOP
      v_sub_job_name := p_job_name || '_' || v_idx;
      v_cron_schedule := build_cron_schedule(
        v_schedule.hour,
        v_schedule.minute,
        v_schedule.days_of_week
      );

      -- Schedule the cron job to call the automation function
      PERFORM cron.schedule(
        v_sub_job_name,
        v_cron_schedule,
        format('SELECT automation.run_job(%L)', p_job_name)
      );

      v_idx := v_idx + 1;
    END LOOP;
  END IF;
END;
$$;

-- Grant execute to authenticated users (API will check auth)
GRANT EXECUTE ON FUNCTION update_cron_schedule(TEXT, schedule_time[], BOOLEAN) TO authenticated;

-- Also update the automation.run_job function to ensure it has proper permissions
CREATE OR REPLACE FUNCTION automation.run_job(p_job_name TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER -- Run with elevated privileges
SET search_path = public, automation
AS $$
DECLARE
  v_schedule RECORD;
  v_jitter_seconds INTEGER;
  v_api_url TEXT;
  v_cron_secret TEXT;
  v_response_id BIGINT;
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

  -- Get API URL and secret
  BEGIN
    v_api_url := current_setting('app.settings.api_url', true);
    v_cron_secret := current_setting('app.settings.cron_secret', true);
  EXCEPTION WHEN OTHERS THEN
    -- Fallback to environment or default
    v_api_url := 'http://localhost:3000';
    v_cron_secret := 'placeholder';
  END;

  -- Build full API URL
  v_api_url := v_api_url || '/api/automation/jobs/' || replace(p_job_name, '_', '-');

  -- Call API endpoint via pg_net
  SELECT INTO v_response_id net.http_post(
    url := v_api_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-api-secret', v_cron_secret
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

  RAISE NOTICE 'Job % executed, response_id: %', p_job_name, v_response_id;

EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Error running job %: %', p_job_name, SQLERRM;
    -- Don't fail the cron job, just log the error
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION automation.run_job(TEXT) TO postgres;

-- Add comment explaining security model
COMMENT ON FUNCTION update_cron_schedule(TEXT, schedule_time[], BOOLEAN) IS
'Updates pg_cron schedules for automation jobs. Runs with SECURITY DEFINER to access cron schema. Called via API after authentication check.';

COMMENT ON FUNCTION automation.run_job(TEXT) IS
'Executes automation jobs with jitter support. Called by pg_cron. Runs with SECURITY DEFINER for pg_net access.';

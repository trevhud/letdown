-- Fix update_cron_schedule to handle non-existent jobs gracefully
-- Issue: Function was failing when trying to unschedule a job that doesn't exist yet

CREATE OR REPLACE FUNCTION update_cron_schedule(
  p_job_name TEXT,
  p_cron_schedule TEXT,
  p_enabled BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  -- Try to unschedule existing job if it exists (ignore error if not found)
  BEGIN
    PERFORM cron.unschedule(p_job_name);
  EXCEPTION WHEN OTHERS THEN
    -- Job doesn't exist yet, that's fine
    NULL;
  END;

  -- Schedule new job if enabled
  IF p_enabled THEN
    PERFORM cron.schedule(
      p_job_name,
      p_cron_schedule,
      format('SELECT automation.run_job(%L)', p_job_name)
    );
  END IF;
END;
$$;

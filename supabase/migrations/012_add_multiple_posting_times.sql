-- Add support for multiple posting times per day
-- Instead of a single cron_schedule, we'll store an array of time configurations

-- Create a custom type for schedule times
CREATE TYPE schedule_time AS (
  hour INTEGER,       -- 0-23
  minute INTEGER,     -- 0-59
  days_of_week INTEGER[]  -- Array of 0-6 (Sun-Sat)
);

-- Add new column for multiple schedule times
ALTER TABLE automation_schedules
  ADD COLUMN schedule_times schedule_time[] DEFAULT ARRAY[]::schedule_time[];

-- Migrate existing single schedule to array format
-- Parse the existing cron_schedule and convert to schedule_times array
DO $$
DECLARE
  r RECORD;
  cron_parts TEXT[];
  v_minute INTEGER;
  v_hour INTEGER;
  v_days_of_week INTEGER[];
  v_schedule_time schedule_time;
BEGIN
  FOR r IN SELECT id, cron_schedule FROM automation_schedules LOOP
    -- Parse cron: "minute hour day month dow"
    cron_parts := string_to_array(r.cron_schedule, ' ');

    v_minute := cron_parts[1]::INTEGER;
    v_hour := cron_parts[2]::INTEGER;

    -- Parse days of week (5th field)
    IF cron_parts[5] = '*' THEN
      v_days_of_week := ARRAY[0,1,2,3,4,5,6];
    ELSE
      -- Parse comma-separated values
      SELECT ARRAY_AGG(day::INTEGER)
      INTO v_days_of_week
      FROM unnest(string_to_array(cron_parts[5], ',')) AS day;
    END IF;

    -- Create the schedule_time record
    v_schedule_time := ROW(v_hour, v_minute, v_days_of_week)::schedule_time;

    -- Update the row with the migrated schedule
    UPDATE automation_schedules
    SET schedule_times = ARRAY[v_schedule_time]
    WHERE id = r.id;
  END LOOP;
END $$;

-- Keep cron_schedule for backward compatibility (will be populated from first schedule_time)
-- But make it nullable since we'll derive it from schedule_times
ALTER TABLE automation_schedules ALTER COLUMN cron_schedule DROP NOT NULL;

-- Function to build cron expression from hour, minute, and days
CREATE OR REPLACE FUNCTION build_cron_schedule(
  p_hour INTEGER,
  p_minute INTEGER,
  p_days_of_week INTEGER[]
)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_days_str TEXT;
BEGIN
  -- Build day of week string
  IF p_days_of_week IS NULL OR array_length(p_days_of_week, 1) = 7 THEN
    v_days_str := '*';
  ELSE
    v_days_str := array_to_string(p_days_of_week, ',');
  END IF;

  -- Return cron format: "minute hour * * days"
  RETURN format('%s %s * * %s', p_minute, p_hour, v_days_str);
END;
$$;

-- Update the update_cron_schedule function to handle multiple schedules
CREATE OR REPLACE FUNCTION update_cron_schedule(
  p_job_name TEXT,
  p_schedule_times schedule_time[],
  p_enabled BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  v_schedule schedule_time;
  v_sub_job_name TEXT;
  v_cron_schedule TEXT;
  v_idx INTEGER;
BEGIN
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

-- Add trigger to keep cron_schedule in sync with first schedule_time (for display/compatibility)
CREATE OR REPLACE FUNCTION sync_cron_schedule()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.schedule_times IS NOT NULL AND array_length(NEW.schedule_times, 1) > 0 THEN
    NEW.cron_schedule := build_cron_schedule(
      (NEW.schedule_times[1]).hour,
      (NEW.schedule_times[1]).minute,
      (NEW.schedule_times[1]).days_of_week
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER sync_cron_schedule_trigger
  BEFORE INSERT OR UPDATE ON automation_schedules
  FOR EACH ROW
  EXECUTE FUNCTION sync_cron_schedule();

-- Grant permissions
GRANT EXECUTE ON FUNCTION build_cron_schedule(INTEGER, INTEGER, INTEGER[]) TO authenticated;
GRANT EXECUTE ON FUNCTION update_cron_schedule(TEXT, schedule_time[], BOOLEAN) TO authenticated;

-- Add automation schedule for content generation
-- This job fetches trending topics and generates articles automatically

-- Insert content_generation schedule
INSERT INTO automation_schedules (job_name, enabled, cron_schedule, batch_size, schedule_times, jitter_enabled, jitter_min_seconds, jitter_max_seconds)
VALUES (
  'content_generation',
  false, -- Disabled by default, admin can enable via dashboard
  '0 6 * * *', -- 6am UTC daily (backward compat, derived from schedule_times)
  10, -- Generate content for 10 trending topics per run
  ARRAY[
    ROW(6, 0, ARRAY[0,1,2,3,4,5,6])::schedule_time -- Daily at 6:00am UTC
  ]::schedule_time[],
  true, -- Jitter enabled
  -300, -- Up to 5 minutes before
  300  -- Up to 5 minutes after
)
ON CONFLICT (job_name) DO NOTHING;

-- Add comment explaining the job
COMMENT ON TABLE automation_schedules IS
'Automation schedules for periodic jobs:
- autopost: Posts approved content to social media
- facebook_page_creation: Creates new Facebook pages
- content_generation: Fetches trending topics and generates articles for review';

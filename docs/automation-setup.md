# Automation Setup Guide

This guide covers setting up the automated content generation, posting, and page creation schedules.

## Prerequisites

1. Supabase project with `pg_cron` extension enabled
2. Environment variables configured (see `.env.example`)
3. Database migrations applied

## Database Settings

The automation system needs access to these Supabase settings:

```sql
-- Set API URL (your production or local URL)
ALTER DATABASE postgres SET app.settings.api_url = 'https://your-domain.com';

-- Set CRON_SECRET (must match CRON_SECRET in .env)
ALTER DATABASE postgres SET app.settings.cron_secret = 'your-secret-key-here';

-- Optional: Set Supabase URL and anon key for edge functions
ALTER DATABASE postgres SET app.settings.supabase_url = 'https://your-project.supabase.co';
ALTER DATABASE postgres SET app.settings.anon_key = 'your-anon-key-here';
```

### To Apply Settings

Connect to your Supabase database via psql:

```bash
# Using Supabase CLI
supabase db remote psql

# Or direct connection
psql "postgresql://postgres.[PROJECT_ID]:[PASSWORD]@aws-0-us-east-1.pooler.supabase.com:5432/postgres"
```

Then run the ALTER DATABASE commands above with your actual values.

## Environment Variables

Make sure these are set in your deployment (Netlify, Vercel, etc.):

```env
# Required for cron authentication
CRON_SECRET=your-secret-key-here  # Must match database setting

# AI Services
ANTHROPIC_API_KEY=sk-ant-...
REPLICATE_API_TOKEN=r8_...

# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...

# Facebook
FACEBOOK_APP_ID=...
FACEBOOK_APP_SECRET=...
FACEBOOK_SYSTEM_USER_TOKEN=...
```

## Enabling Automation Jobs

### Via Dashboard (Recommended)

1. Go to `https://your-domain.com/dashboard`
2. Expand "Automation Schedules" section
3. For each job (Content Generation, Autopost, Facebook Page Creation):
   - Click the "Disabled" button to toggle to "Enabled"
   - Adjust schedule times if needed (default times are recommended)
   - Configure jitter (randomization) - default ±5 minutes
   - Set batch size (how many items to process per run)
   - Click "Save Schedule"

### Via SQL (Alternative)

```sql
-- Enable content generation (daily at 6am UTC, 10 topics)
UPDATE automation_schedules
SET enabled = true
WHERE job_name = 'content_generation';

-- Enable autoposting (daily at 8pm UTC, 5 posts)
UPDATE automation_schedules
SET enabled = true
WHERE job_name = 'autopost';

-- Enable page creation (Sundays at 2am UTC, 3 pages)
UPDATE automation_schedules
SET enabled = true
WHERE job_name = 'facebook_page_creation';
```

Then trigger the cron schedule update:

```sql
SELECT update_cron_schedule(
  'content_generation',
  ARRAY[ROW(6, 0, ARRAY[0,1,2,3,4,5,6])::schedule_time],
  true
);
```

## Monitoring Automation Jobs

### Check Cron Jobs

```sql
-- View all scheduled cron jobs
SELECT * FROM cron.job ORDER BY jobname;

-- View recent job executions
SELECT
  jobid,
  runid,
  job_pid,
  database,
  username,
  command,
  status,
  return_message,
  start_time,
  end_time
FROM cron.job_run_details
ORDER BY start_time DESC
LIMIT 20;
```

### Check Automation Schedule Status

```sql
-- View all automation schedules
SELECT
  job_name,
  enabled,
  schedule_times,
  jitter_enabled,
  batch_size,
  last_run_at,
  total_runs
FROM automation_schedules
ORDER BY job_name;
```

### Check API Logs

For Netlify deployments:

```bash
netlify logs
```

Or check Supabase logs:

```bash
# Using Supabase MCP (if available)
supabase get_logs --service api

# Or via dashboard
# https://supabase.com/dashboard/project/[PROJECT_ID]/logs/edge-functions
```

## Troubleshooting

### "Permission denied for schema cron"

This means the `update_cron_schedule` function doesn't have permissions. Run migration `015_fix_cron_permissions.sql`:

```bash
supabase db push
```

### "CRON_SECRET not configured"

Set the `CRON_SECRET` environment variable and database setting (see above).

### Jobs not running

1. Check if jobs are enabled:

   ```sql
   SELECT job_name, enabled FROM automation_schedules;
   ```

2. Check if cron jobs are scheduled:

   ```sql
   SELECT * FROM cron.job WHERE jobname LIKE 'content_generation%' OR jobname LIKE 'autopost%';
   ```

3. Check recent job execution errors:

   ```sql
   SELECT * FROM cron.job_run_details WHERE status = 'failed' ORDER BY start_time DESC LIMIT 10;
   ```

4. Verify API endpoint is accessible:
   ```bash
   curl -X POST https://your-domain.com/api/automation/jobs/content-generation \
     -H "Content-Type: application/json" \
     -H "x-api-secret: your-secret" \
     -d '{"batch_size": 1, "triggered_by": "manual"}'
   ```

### Content not being generated

1. Check if trending sources are enabled in `src/config/constants.ts`:

   ```typescript
   TRENDING: {
     sources: [
       { name: 'snopes', enabled: true, ... },
       { name: 'politifact', enabled: true, ... },
       // ...
     ]
   }
   ```

2. Check if topics are being fetched:

   ```sql
   SELECT COUNT(*) FROM trending_topics WHERE fetched_at > NOW() - INTERVAL '24 hours';
   ```

3. Check for pending content:
   ```sql
   SELECT COUNT(*) FROM generated_content WHERE status = 'pending';
   ```

## Default Schedule Times

All times are in UTC:

- **Content Generation**: Daily at 6:00am (±5 min)
  - Fetches trending topics
  - Generates 10 articles
  - Stores with `status='pending'`

- **Autoposting**: Daily at 8:00pm (±5 min)
  - Posts 5 approved articles
  - Updates to `status='published'`

- **Page Creation**: Sundays at 2:00am (±5 min)
  - Creates 3 new Facebook pages
  - Customizes and posts welcome content

**Human review happens between 6am and 8pm** - giving you time to review and approve content before it's posted!

## Recommended Workflow

1. **Morning**: Content generation runs at 6am
2. **During the day**: Review content in `/dashboard/review`
   - Approve good content (status → 'approved')
   - Reject poor content (status → 'rejected')
3. **Evening**: Autopost runs at 8pm, publishes approved content
4. **Weekly**: Page creation runs Sunday 2am, creates new pages

This gives you a steady pipeline of content with human oversight at the critical approval stage.

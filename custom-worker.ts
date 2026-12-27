// Custom Cloudflare Worker entrypoint wrapping OpenNext's generated worker
// to add the scheduled() Cron Trigger handler for Letdown automation jobs.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore Generated at build time by @opennextjs/cloudflare
import { default as openNextHandler } from './.open-next/worker.js';

interface ScheduleTime {
  hour: number;
  minute: number;
  days_of_week: number[];
}

interface ScheduleRow {
  id: string;
  job_name: string;
  enabled: number;
  schedule_times: string | null;
  batch_size: number | null;
  last_run_at: string | null;
  total_runs: number | null;
}

const JOB_ENDPOINTS: Record<string, string> = {
  trending_fetch: '/api/trending/fetch',
  content_generation: '/api/automation/jobs/content-generation',
  process_queue: '/api/automation/jobs/process-queue-item',
  autopost: '/api/automation/jobs/autopost',
};

function isDueNow(schedule: ScheduleRow, now: Date): boolean {
  if (!schedule.enabled) return false;
  if (!schedule.schedule_times) return false;

  let times: ScheduleTime[];
  try {
    times = JSON.parse(schedule.schedule_times) as ScheduleTime[];
  } catch {
    return false;
  }

  const day = now.getUTCDay();
  const hour = now.getUTCHours();
  const minute = now.getUTCMinutes();
  const bucketMinute = Math.floor(minute / 10) * 10;

  // Avoid double-running within the same 10-minute bucket
  if (schedule.last_run_at) {
    const lastRun = new Date(schedule.last_run_at);
    if (now.getTime() - lastRun.getTime() < 9 * 60 * 1000) {
      return false;
    }
  }

  return times.some(t => {
    const daysMatch = !t.days_of_week || t.days_of_week.includes(day);
    const timeBucket = Math.floor(t.minute / 10) * 10;
    return daysMatch && t.hour === hour && timeBucket === bucketMinute;
  });
}

const worker = {
  fetch: openNextHandler.fetch,

  async scheduled(
    controller: ScheduledController,
    env: CloudflareEnv,
    ctx: ExecutionContext
  ) {
    const now = new Date(controller.scheduledTime);
    const db = (env as unknown as { DB: D1Database }).DB;
    const cronSecret = (env as unknown as { CRON_SECRET?: string }).CRON_SECRET || '';
    const baseUrl =
      (env as unknown as { NEXT_PUBLIC_BASE_URL?: string }).NEXT_PUBLIC_BASE_URL ||
      'https://letdown.trevhud.workers.dev';

    const { results } = await db
      .prepare('SELECT * FROM automation_schedules WHERE enabled = 1')
      .all<ScheduleRow>();

    if (!results || results.length === 0) {
      console.log('[cron] No enabled automation schedules');
      return;
    }

    for (const schedule of results) {
      if (!isDueNow(schedule, now)) continue;
      const endpoint = JOB_ENDPOINTS[schedule.job_name];
      if (!endpoint) continue;

      console.log(`[cron] Dispatching due job: ${schedule.job_name} -> ${endpoint}`);
      ctx.waitUntil(
        (async () => {
          try {
            await db
              .prepare(
                'UPDATE automation_schedules SET last_run_at = ?, total_runs = COALESCE(total_runs, 0) + 1 WHERE id = ?'
              )
              .bind(now.toISOString(), schedule.id)
              .run();

            const req = new Request(`${baseUrl}${endpoint}`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-api-secret': cronSecret,
                Authorization: `Bearer ${cronSecret}`,
              },
              body: JSON.stringify({
                batch_size: schedule.batch_size ?? 5,
                source: 'cloudflare-cron',
              }),
            });

            const res = await openNextHandler.fetch(req, env, ctx);
            console.log(
              `[cron] Job ${schedule.job_name} finished with status ${res.status}`
            );
          } catch (err) {
            console.error(`[cron] Job ${schedule.job_name} failed:`, err);
          }
        })()
      );
    }
  },
};

export default worker;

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
  jitter_enabled: number | null;
  batch_size: number | null;
  last_run_at: string | null;
  total_runs: number | null;
}

const JOB_ENDPOINTS: Record<string, string> = {
  trending_fetch: '/api/trending/fetch',
  content_generation: '/api/automation/jobs/content-generation',
  process_queue: '/api/automation/jobs/process-queue-item',
  autopost: '/api/automation/jobs/autopost',
  fb_warmup: '/api/automation/jobs/fb-warmup',
};

const ACTIVE_WINDOW_HOURS = 19; // 6:00 AM ET through 10:00 PM PT (1:00 AM ET)
const ACTIVE_WINDOW_MINUTES = ACTIVE_WINDOW_HOURS * 60; // 1140 min
const CRON_TICK_MINUTES = 10;
const TICKS_PER_WINDOW = ACTIVE_WINDOW_MINUTES / CRON_TICK_MINUTES; // 114

/**
 * Returns the current hour (0-23) in America/New_York (handles EST/EDT automatically).
 */
function getEasternHour(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour: 'numeric',
    hour12: false,
  }).formatToParts(now);
  const hourStr = parts.find(p => p.type === 'hour')?.value ?? '0';
  return Number(hourStr) % 24;
}

/**
 * Active posting window: 6:00 AM Eastern to 10:00 PM Pacific (= 1:00 AM Eastern).
 * Quiet hours are 1:00 AM - 5:59 AM Eastern (10:00 PM - 2:59 AM Pacific).
 */
function isInPostingWindow(now: Date): boolean {
  const easternHour = getEasternHour(now);
  return easternHour >= 6 || easternHour < 1;
}

/**
 * Dynamic pacing for autopost: distributes `schedule.batch_size` (daily target posts)
 * evenly across the 19-hour window (6:00 AM ET - 10:00 PM PT) so volume scales
 * automatically without hardcoding time slots.
 */
function getAutopostDispatch(
  schedule: ScheduleRow,
  now: Date
): { due: boolean; postsThisTick: number } {
  if (!schedule.enabled) return { due: false, postsThisTick: 0 };
  if (!isInPostingWindow(now)) return { due: false, postsThisTick: 0 };

  const dailyTarget = Math.max(1, schedule.batch_size ?? 16);

  // High volume (> 114 posts/day): post multiple per 10-minute tick
  if (dailyTarget > TICKS_PER_WINDOW) {
    if (schedule.last_run_at) {
      const elapsedMs = now.getTime() - new Date(schedule.last_run_at).getTime();
      if (elapsedMs < 9 * 60 * 1000) return { due: false, postsThisTick: 0 };
    }
    return { due: true, postsThisTick: Math.ceil(dailyTarget / TICKS_PER_WINDOW) };
  }

  // Normal volume (<= 114 posts/day): 1 post every (1140 / dailyTarget) minutes
  const baseIntervalMs = (ACTIVE_WINDOW_MINUTES / dailyTarget) * 60 * 1000;
  // Optional light jitter (+/- 10%, max +/- 10 min) so posting doesn't look robotic
  const jitterRatio = schedule.jitter_enabled ? (Math.random() * 0.2 - 0.1) : 0;
  const jitterMs = Math.max(
    -10 * 60 * 1000,
    Math.min(10 * 60 * 1000, baseIntervalMs * jitterRatio)
  );
  const targetIntervalMs = Math.max(9 * 60 * 1000, baseIntervalMs + jitterMs);

  if (schedule.last_run_at) {
    const elapsedMs = now.getTime() - new Date(schedule.last_run_at).getTime();
    if (elapsedMs < targetIntervalMs - 30_000) {
      return { due: false, postsThisTick: 0 };
    }
  }

  return { due: true, postsThisTick: 1 };
}

function isFixedScheduleDueNow(schedule: ScheduleRow, now: Date): boolean {
  if (!schedule.enabled) return false;

  // Avoid double-running within the same 10-minute bucket
  if (schedule.last_run_at) {
    const lastRun = new Date(schedule.last_run_at);
    if (now.getTime() - lastRun.getTime() < 9 * 60 * 1000) {
      return false;
    }
  }

  // process_queue runs on every 10-minute tick during the active window so the queue always drains
  if (schedule.job_name === 'process_queue') {
    return isInPostingWindow(now);
  }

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
      'https://let-down.org';

    // Hourly Facebook post insights sync (impressions, clicks, reactions, shares)
    if (now.getUTCMinutes() < 10) {
      ctx.waitUntil(
        (async () => {
          try {
            const req = new Request(
              `${baseUrl}/api/facebook/posts/sync-metrics`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-api-secret': cronSecret,
                },
              }
            );
            const res = await openNextHandler.fetch(req, env, ctx);
            console.log(`[cron] sync-metrics finished with status ${res.status}`);
          } catch (err) {
            console.error('[cron] sync-metrics failed:', err);
          }
        })()
      );
    }

    const { results } = await db
      .prepare('SELECT * FROM automation_schedules WHERE enabled = 1')
      .all<ScheduleRow>();

    if (!results || results.length === 0) {
      console.log('[cron] No enabled automation schedules');
      return;
    }

    for (const schedule of results) {
      const endpoint = JOB_ENDPOINTS[schedule.job_name];
      if (!endpoint) continue;

      let batchSizeForCall = schedule.batch_size ?? 5;
      if (schedule.job_name === 'autopost') {
        const dispatch = getAutopostDispatch(schedule, now);
        if (!dispatch.due) continue;
        batchSizeForCall = dispatch.postsThisTick;
      } else {
        if (!isFixedScheduleDueNow(schedule, now)) continue;
      }

      console.log(
        `[cron] Dispatching due job: ${schedule.job_name} (batch=${batchSizeForCall}) -> ${endpoint}`
      );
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
                batch_size: batchSizeForCall,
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

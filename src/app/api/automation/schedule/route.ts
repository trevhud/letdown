import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getDB, hydrateSchedule, nowIso, type ScheduleTime } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request.headers);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = await getDB();
    const jobName = request.nextUrl.searchParams.get('job_name');

    if (!jobName) {
      const { results } = await db
        .prepare('SELECT * FROM automation_schedules ORDER BY job_name')
        .all<Record<string, unknown>>();
      return NextResponse.json(
        (results || []).map(r => hydrateSchedule(r)).filter(Boolean)
      );
    }

    const row = await db
      .prepare('SELECT * FROM automation_schedules WHERE job_name = ? LIMIT 1')
      .bind(jobName)
      .first<Record<string, unknown>>();

    if (!row) {
      return NextResponse.json(
        { error: 'Schedule not found' },
        { status: 404 }
      );
    }
    return NextResponse.json(hydrateSchedule(row));
  } catch (error) {
    console.error('Error fetching schedule:', error);
    return NextResponse.json(
      { error: 'Failed to fetch schedule' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request.headers);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json()) as {
      job_name?: string;
      enabled?: boolean;
      schedule_times?: ScheduleTime[];
      jitter_enabled?: boolean;
      jitter_min_seconds?: number;
      jitter_max_seconds?: number;
      batch_size?: number;
    };

    const {
      job_name,
      enabled,
      schedule_times,
      jitter_enabled,
      jitter_min_seconds,
      jitter_max_seconds,
      batch_size,
    } = body;

    if (!job_name) {
      return NextResponse.json(
        { error: 'job_name is required' },
        { status: 400 }
      );
    }

    if (
      !schedule_times ||
      !Array.isArray(schedule_times) ||
      schedule_times.length === 0
    ) {
      return NextResponse.json(
        { error: 'schedule_times is required and must be a non-empty array' },
        { status: 400 }
      );
    }

    for (const time of schedule_times) {
      if (typeof time.hour !== 'number' || time.hour < 0 || time.hour > 23) {
        return NextResponse.json(
          { error: 'Invalid hour in schedule_times' },
          { status: 400 }
        );
      }
      if (
        typeof time.minute !== 'number' ||
        time.minute < 0 ||
        time.minute > 59
      ) {
        return NextResponse.json(
          { error: 'Invalid minute in schedule_times' },
          { status: 400 }
        );
      }
      if (!Array.isArray(time.days_of_week) || time.days_of_week.length === 0) {
        return NextResponse.json(
          { error: 'Invalid days_of_week in schedule_times' },
          { status: 400 }
        );
      }
      for (const day of time.days_of_week) {
        if (typeof day !== 'number' || day < 0 || day > 6) {
          return NextResponse.json(
            { error: 'Invalid day in days_of_week' },
            { status: 400 }
          );
        }
      }
    }

    if (batch_size && (batch_size < 1 || batch_size > 500)) {
      return NextResponse.json(
        { error: 'batch_size must be between 1 and 500' },
        { status: 400 }
      );
    }

    const db = await getDB();
    await db
      .prepare(
        `UPDATE automation_schedules
         SET enabled = ?, schedule_times = ?, jitter_enabled = ?,
             jitter_min_seconds = ?, jitter_max_seconds = ?, batch_size = ?,
             updated_at = ?, updated_by = ?
         WHERE job_name = ?`
      )
      .bind(
        enabled ? 1 : 0,
        JSON.stringify(schedule_times),
        jitter_enabled ? 1 : 0,
        jitter_min_seconds ?? 0,
        jitter_max_seconds ?? 0,
        batch_size ?? 5,
        nowIso(),
        user.email,
        job_name
      )
      .run();

    const updated = await db
      .prepare('SELECT * FROM automation_schedules WHERE job_name = ? LIMIT 1')
      .bind(job_name)
      .first<Record<string, unknown>>();

    return NextResponse.json({
      success: true,
      schedule: hydrateSchedule(updated),
      message: `Schedule updated successfully. ${enabled ? `${schedule_times.length} time slot(s) configured.` : 'Job is now disabled.'}`,
    });
  } catch (error) {
    console.error('Error updating schedule:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to update schedule',
      },
      { status: 500 }
    );
  }
}

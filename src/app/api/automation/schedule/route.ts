import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase';

// Validate cron expression (basic validation)
function validateCronExpression(cron: string): boolean {
  const parts = cron.split(' ');
  if (parts.length !== 5) return false;

  // Validate each part (minute, hour, day, month, day of week)
  const ranges = [
    { min: 0, max: 59 }, // minute
    { min: 0, max: 23 }, // hour
    { min: 1, max: 31 }, // day of month
    { min: 1, max: 12 }, // month
    { min: 0, max: 6 }, // day of week
  ];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part === '*') continue;

    // Handle comma-separated values
    const values = part.split(',');
    for (const value of values) {
      const num = parseInt(value);
      if (isNaN(num) || num < ranges[i].min || num > ranges[i].max) {
        return false;
      }
    }
  }

  return true;
}

// GET /api/automation/schedule?job_name=autopost
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const jobName = request.nextUrl.searchParams.get('job_name');

    if (!jobName) {
      // Return all schedules
      const { data, error } = await supabaseAdmin
        .from('automation_schedules')
        .select('*')
        .order('job_name');

      if (error) throw error;
      return NextResponse.json(data);
    }

    // Return specific schedule
    const { data, error } = await supabaseAdmin
      .from('automation_schedules')
      .select('*')
      .eq('job_name', jobName)
      .single();

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching schedule:', error);
    return NextResponse.json(
      { error: 'Failed to fetch schedule' },
      { status: 500 }
    );
  }
}

// POST /api/automation/schedule
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      job_name,
      enabled,
      schedule_times, // Array of {hour, minute, days_of_week}
      jitter_enabled,
      jitter_min_seconds,
      jitter_max_seconds,
      batch_size,
    } = body;

    // Validation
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

    // Validate each schedule time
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

    if (batch_size && (batch_size < 1 || batch_size > 100)) {
      return NextResponse.json(
        { error: 'batch_size must be between 1 and 100' },
        { status: 400 }
      );
    }

    // Update automation_schedules table
    const { data: scheduleData, error: updateError } = await supabaseAdmin
      .from('automation_schedules')
      .update({
        enabled,
        schedule_times,
        jitter_enabled,
        jitter_min_seconds,
        jitter_max_seconds,
        batch_size,
        updated_at: new Date().toISOString(),
        updated_by: user.email,
      })
      .eq('job_name', job_name)
      .select()
      .single();

    if (updateError) throw updateError;

    // Update pg_cron schedule via database function
    const { error: cronError } = await supabaseAdmin.rpc(
      'update_cron_schedule',
      {
        p_job_name: job_name,
        p_schedule_times: schedule_times,
        p_enabled: enabled,
      }
    );

    if (cronError) {
      console.error('Error updating pg_cron:', cronError);
      // Don't fail the request, just log the error
      // The schedule is still saved in the database
    }

    return NextResponse.json({
      success: true,
      schedule: scheduleData,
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

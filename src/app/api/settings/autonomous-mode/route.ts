import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase';

// GET /api/settings/autonomous-mode
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Fetch autonomous mode setting
    const { data, error } = await supabaseAdmin
      .from('automation_config')
      .select('value')
      .eq('key', 'autonomous_mode')
      .single();

    if (error) {
      console.error('Error fetching autonomous mode:', error);
      return NextResponse.json(
        { error: 'Failed to fetch autonomous mode setting' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      enabled: data.value === 'true',
    });
  } catch (error) {
    console.error('Error in autonomous mode GET:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/settings/autonomous-mode
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { enabled } = await request.json();

    if (typeof enabled !== 'boolean') {
      return NextResponse.json(
        { error: 'enabled must be a boolean' },
        { status: 400 }
      );
    }

    // Update autonomous mode setting
    const { error } = await supabaseAdmin
      .from('automation_config')
      .update({
        value: enabled ? 'true' : 'false',
        updated_at: new Date().toISOString(),
      })
      .eq('key', 'autonomous_mode');

    if (error) {
      console.error('Error updating autonomous mode:', error);
      return NextResponse.json(
        { error: 'Failed to update autonomous mode setting' },
        { status: 500 }
      );
    }

    console.log(
      `[AutonomousMode] Updated to: ${enabled ? 'ON' : 'OFF'} by ${user.email}`
    );

    return NextResponse.json({
      success: true,
      enabled,
      message: `Autonomous mode ${enabled ? 'enabled' : 'disabled'}. Content will ${enabled ? 'skip review and go directly to approved' : 'require human review before posting'}.`,
    });
  } catch (error) {
    console.error('Error in autonomous mode POST:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

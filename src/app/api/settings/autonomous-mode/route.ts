import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getDB, nowIso } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request.headers);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = await getDB();
    const row = await db
      .prepare("SELECT value FROM automation_config WHERE key = 'autonomous_mode'")
      .first<{ value: string }>();

    return NextResponse.json({ enabled: row?.value === 'true' });
  } catch (error) {
    console.error('Error in autonomous mode GET:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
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

    const { enabled } = (await request.json()) as { enabled?: unknown };
    if (typeof enabled !== 'boolean') {
      return NextResponse.json(
        { error: 'enabled must be a boolean' },
        { status: 400 }
      );
    }

    const db = await getDB();
    await db
      .prepare(
        `INSERT INTO automation_config (key, value, updated_at)
         VALUES ('autonomous_mode', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind(enabled ? 'true' : 'false', nowIso())
      .run();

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

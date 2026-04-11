import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { pageId, status } = body;

    if (!pageId) {
      return NextResponse.json(
        { error: 'pageId is required' },
        { status: 400 }
      );
    }

    if (!['active', 'banned', 'rate_limited', 'disabled'].includes(status)) {
      return NextResponse.json(
        {
          error:
            'status must be "active", "banned", "rate_limited", or "disabled"',
        },
        { status: 400 }
      );
    }

    // Update the page's status
    const { error } = await supabaseAdmin
      .from('facebook_pages')
      .update({ status })
      .eq('page_id', pageId);

    if (error) {
      throw new Error(`Failed to update status: ${error.message}`);
    }

    return NextResponse.json({
      success: true,
      message: `Updated status to ${status}`,
    });
  } catch (error) {
    const err = error as Error;
    console.error('Update status error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

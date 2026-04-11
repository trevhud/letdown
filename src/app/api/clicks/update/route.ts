import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/client';

export const runtime = 'edge';

interface UpdateClickRequest {
  click_id: string;
  time_on_page?: number;
  scroll_depth?: number;
}

export async function POST(request: NextRequest) {
  try {
    const body: UpdateClickRequest = await request.json();
    const { click_id, time_on_page, scroll_depth } = body;

    // Validate required fields
    if (!click_id) {
      return NextResponse.json(
        { error: 'Missing required field: click_id' },
        { status: 400 }
      );
    }

    // At least one metric must be provided
    if (time_on_page === undefined && scroll_depth === undefined) {
      return NextResponse.json(
        { error: 'Must provide at least one metric to update' },
        { status: 400 }
      );
    }

    // Create Supabase client (uses anon key, RLS allows public inserts/updates)
    const supabase = createClient();

    // Build update object with only provided fields
    const updateData: Record<string, number> = {};
    if (time_on_page !== undefined) {
      updateData.time_on_page = Math.floor(time_on_page); // Convert to integer seconds
    }
    if (scroll_depth !== undefined) {
      updateData.scroll_depth = Math.min(
        100,
        Math.max(0, Math.floor(scroll_depth))
      ); // Clamp to 0-100
    }

    // Update click record
    const { error: updateError } = await supabase
      .from('clicks')
      .update(updateData)
      .eq('id', click_id);

    if (updateError) {
      console.error('[ClickTracker] Error updating click:', updateError);
      return NextResponse.json(
        { error: 'Failed to update click' },
        { status: 500 }
      );
    }

    console.log('[ClickTracker] Click updated:', {
      click_id,
      time_on_page,
      scroll_depth,
    });

    return NextResponse.json({
      success: true,
      click_id,
    });
  } catch (error) {
    console.error('[ClickTracker] Error updating click:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to update click',
      },
      { status: 500 }
    );
  }
}

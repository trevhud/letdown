import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { contentId } = await request.json();

    if (!contentId) {
      return NextResponse.json(
        { error: 'Content ID is required' },
        { status: 400 }
      );
    }

    const { error } = await supabaseAdmin
      .from('generated_content')
      .delete()
      .eq('id', contentId);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    const err = error as Error;
    console.error('[DELETE] Error deleting content:', err.message);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

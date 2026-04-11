import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { contentId } = await request.json();

    const { data, error } = await supabaseAdmin
      .from('generated_content')
      .update({
        status: 'rejected',
        reviewed_at: new Date().toISOString(),
        reviewed_by: 'admin', // TODO: Get from auth session
      })
      .eq('id', contentId)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, content: data });
  } catch (error) {
    const err = error as Error;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

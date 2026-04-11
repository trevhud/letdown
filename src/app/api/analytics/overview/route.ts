import { NextRequest, NextResponse } from 'next/server';
import { container } from '@/lib/di-container';
import { IAnalyticsService } from '@/services/interfaces/IAnalyticsService';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  try {
    // Verify authentication (only authenticated users can view analytics)
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Parse query parameters
    const searchParams = request.nextUrl.searchParams;
    const daysBack = parseInt(searchParams.get('daysBack') || '30', 10);

    // Resolve analytics service from DI container
    const analyticsService =
      container.resolve<IAnalyticsService>('AnalyticsService');

    // Get overview stats
    const stats = await analyticsService.getOverviewStats(daysBack);

    return NextResponse.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('[Analytics] Error fetching overview stats:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to fetch analytics',
      },
      { status: 500 }
    );
  }
}

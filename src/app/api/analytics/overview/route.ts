import { NextRequest, NextResponse } from 'next/server';
import { container } from '@/lib/di-container';
import { IAnalyticsService } from '@/services/interfaces/IAnalyticsService';
import { getSessionUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request.headers);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const daysBack = parseInt(searchParams.get('daysBack') || '30', 10);

    const analyticsService =
      container.resolve<IAnalyticsService>('AnalyticsService');
    const stats = await analyticsService.getOverviewStats(daysBack);

    return NextResponse.json({ success: true, data: stats });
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

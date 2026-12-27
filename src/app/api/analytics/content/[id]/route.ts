import { NextRequest, NextResponse } from 'next/server';
import { container } from '@/lib/di-container';
import { IAnalyticsService } from '@/services/interfaces/IAnalyticsService';
import { getSessionUser } from '@/lib/auth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser(request.headers);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const analyticsService =
      container.resolve<IAnalyticsService>('AnalyticsService');
    const analytics = await analyticsService.getContentAnalytics(id);

    if (!analytics) {
      return NextResponse.json({ error: 'Content not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: analytics });
  } catch (error) {
    console.error('[Analytics] Error fetching content analytics:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to fetch content analytics',
      },
      { status: 500 }
    );
  }
}

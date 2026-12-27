import { container } from '@/lib/di-container';
import { PageCreationOrchestrator } from '@/services/facebook/PageCreationOrchestrator';
import { getDB, type FacebookPageRow } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { page_id } = (await request.json()) as { page_id?: string };

    if (!page_id) {
      return NextResponse.json(
        { error: 'page_id is required' },
        { status: 400 }
      );
    }

    const db = await getDB();
    const page = await db
      .prepare(
        "SELECT page_id, page_name, access_token, category, status FROM facebook_pages WHERE page_id = ? AND status = 'active' LIMIT 1"
      )
      .bind(page_id)
      .first<
        Pick<
          FacebookPageRow,
          'page_id' | 'page_name' | 'access_token' | 'category' | 'status'
        >
      >();

    if (!page) {
      return NextResponse.json(
        { error: `Page not found: ${page_id}` },
        { status: 404 }
      );
    }

    const orchestrator = container.resolve<PageCreationOrchestrator>(
      'PageCreationOrchestrator'
    );

    const result = await orchestrator.customizeExistingPage(
      page.page_id,
      page.page_name,
      page.category || 'Just For Fun',
      page.access_token
    );

    if (!result.success) {
      return NextResponse.json(
        {
          error: result.error || 'Failed to customize page',
          step: result.step,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      pageId: result.pageId,
      pageName: result.pageName,
      message: 'Page customized successfully',
    });
  } catch (error) {
    const err = error as Error;
    console.error('Page customization error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

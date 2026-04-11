import { container } from '@/lib/di-container';
import { PageCreationOrchestrator } from '@/services/facebook/PageCreationOrchestrator';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/facebook/pages/customize
 *
 * Customize an existing Facebook page with AI-generated content:
 * - Profile picture, cover photo, featured photos
 * - Metadata (bio, description, contact info)
 * - Welcome post + 3 initial posts
 *
 * Request body:
 * {
 *   "page_id": "123456789" // Facebook page ID
 * }
 *
 * Response:
 * {
 *   "success": true,
 *   "pageId": "123456789",
 *   "pageName": "Example Page",
 *   "accessToken": "..."
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const { page_id } = await request.json();

    if (!page_id) {
      return NextResponse.json(
        { error: 'page_id is required' },
        { status: 400 }
      );
    }

    // Fetch page from database
    const { data: page, error: fetchError } = await supabaseAdmin
      .from('facebook_pages')
      .select('page_id, page_name, access_token, category, status')
      .eq('page_id', page_id)
      .eq('status', 'active')
      .single();

    if (fetchError || !page) {
      return NextResponse.json(
        { error: `Page not found: ${page_id}` },
        { status: 404 }
      );
    }

    // Get orchestrator from DI container
    const orchestrator = container.resolve<PageCreationOrchestrator>(
      'PageCreationOrchestrator'
    );

    // Customize the page
    console.log(`API: Customizing page ${page.page_name} (${page_id})`);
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

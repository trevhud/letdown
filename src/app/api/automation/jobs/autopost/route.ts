import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

// Verify API secret
function verifyApiSecret(request: NextRequest): boolean {
  const apiSecret = request.headers.get('x-api-secret');
  const expectedSecret = process.env.CRON_SECRET;

  if (!expectedSecret) {
    console.warn('[Autopost] CRON_SECRET not configured');
    return false;
  }

  return apiSecret === expectedSecret;
}

// POST /api/automation/jobs/autopost
// Orchestrator that spawns parallel API calls for each post
export async function POST(request: NextRequest) {
  try {
    // Verify API secret from pg_cron
    if (!verifyApiSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { batch_size = 1, triggered_by } = body;

    console.log(
      `[Autopost] Triggered by: ${triggered_by}, batch size: ${batch_size}`
    );

    // Fetch approved content (not yet posted)
    const { data: approvedContent, error: fetchError } = await supabaseAdmin
      .from('generated_content')
      .select('*')
      .eq('status', 'approved')
      .order('created_at', { ascending: true })
      .limit(batch_size);

    if (fetchError) throw fetchError;

    if (!approvedContent || approvedContent.length === 0) {
      console.log('[Autopost] No approved content found');
      return NextResponse.json({
        success: true,
        message: 'No approved content to post',
        posted: 0,
      });
    }

    console.log(`[Autopost] Found ${approvedContent.length} approved items`);

    // Pre-assign different pages to each content item to avoid posting to same page
    // Get all active pages, ordered by last_post_at (oldest first)
    const { data: pages, error: pagesError } = await supabaseAdmin
      .from('facebook_pages')
      .select('*')
      .eq('status', 'active')
      .order('last_post_at', { ascending: true, nullsFirst: true })
      .limit(approvedContent.length);

    if (pagesError) {
      console.error('[Autopost] Failed to fetch pages:', pagesError);
      throw pagesError;
    }

    if (!pages || pages.length === 0) {
      console.log('[Autopost] No active Facebook pages available');
      return NextResponse.json({
        success: false,
        message: 'No active Facebook pages available',
        posted: 0,
      });
    }

    console.log(
      `[Autopost] Assigning ${approvedContent.length} posts to ${pages.length} pages`
    );
    console.log('[Autopost] Spawning parallel post requests...');

    // Get the base URL and API secret for making internal API calls
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org';
    const apiSecret = process.env.CRON_SECRET;

    // Spawn parallel API calls for each content item with pre-assigned pages
    // Use Promise.allSettled to let all calls complete even if some fail
    const postPromises = approvedContent.map((content, index) => {
      // Round-robin assignment: if we have more content than pages, cycle through pages
      const assignedPage = pages[index % pages.length];

      console.log(
        `[Autopost] Assigning content "${content.headline}" to page "${assignedPage.page_name}"`
      );

      return fetch(`${baseUrl}/api/social/post-single`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-secret': apiSecret || '',
        },
        body: JSON.stringify({
          contentId: content.id,
          pageId: assignedPage.page_id, // Pass specific page to use
        }),
      })
        .then(async res => ({
          contentId: content.id,
          headline: content.headline,
          pageName: assignedPage.page_name,
          success: res.ok,
          response: await res.json().catch(() => ({})),
        }))
        .catch(error => ({
          contentId: content.id,
          headline: content.headline,
          pageName: assignedPage.page_name,
          success: false,
          error: error instanceof Error ? error.message : 'Request failed',
        }));
    });

    // Wait for all posts to complete
    const results = await Promise.allSettled(postPromises);

    // Extract results from settled promises
    const finalResults = results.map(result =>
      result.status === 'fulfilled'
        ? result.value
        : {
            success: false,
            error: 'Promise rejected',
          }
    );

    const successCount = finalResults.filter(r => r.success).length;

    console.log(
      `[Autopost] Completed: ${successCount}/${approvedContent.length} successful`
    );

    return NextResponse.json({
      success: true,
      message: `Posted ${successCount} of ${approvedContent.length} items`,
      posted: successCount,
      results: finalResults,
    });
  } catch (error) {
    console.error('[Autopost] Error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to process autopost job',
      },
      { status: 500 }
    );
  }
}

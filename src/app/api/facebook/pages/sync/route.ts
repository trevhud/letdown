import { container } from '@/lib/di-container';
import { FacebookPageSyncService } from '@/services/facebook/FacebookPageSyncService';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { pageId, importMissing = true } = body;

    // Get sync service from DI container
    const syncService = container.resolve<FacebookPageSyncService>(
      'FacebookPageSyncService'
    );

    // Sync page(s) and optionally import missing pages from Facebook
    const result = pageId
      ? await syncService.syncSinglePage(pageId)
      : await syncService.syncPageStats({ importMissing });

    // Build response message
    let message = '';
    if (result.pagesImported > 0) {
      message = `Imported ${result.pagesImported} page(s) and synced ${result.pagesSynced} page(s)`;
    } else {
      message = `Synced ${result.pagesSynced} page(s)`;
    }

    // Always include errors in response for debugging
    const response = {
      success: result.success,
      pagesSynced: result.pagesSynced,
      pagesImported: result.pagesImported,
      message,
      ...(result.errors.length > 0 && { errors: result.errors }),
    };

    if (!result.success && result.errors.length > 0) {
      console.error('[Sync API] Errors occurred:', result.errors);
      return NextResponse.json(response, { status: 207 }); // Multi-Status
    }

    return NextResponse.json(response);
  } catch (error) {
    const err = error as Error;
    console.error('Facebook page sync API error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

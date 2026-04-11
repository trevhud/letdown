import { container } from '@/lib/di-container';
import {
  PageIdeaGenerator,
  PageIdea,
} from '@/services/facebook/PageIdeaGenerator';
import { PageBalanceService } from '@/services/facebook/PageBalanceService';
import { PageCreationOrchestrator } from '@/services/facebook/PageCreationOrchestrator';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { chromium } from 'playwright';

/**
 * POST /api/facebook/pages/create
 *
 * Create a SINGLE Facebook page with AI-generated content, automatically balancing left/right distribution:
 * 1. Check current left/right page balance
 * 2. Determine which sentiment is underrepresented
 * 3. Fetch existing pages to avoid duplication
 * 4. Generate page idea for the needed sentiment
 * 5. Create page via Playwright (requires Chrome with remote debugging)
 * 6. Customize with images, metadata, posts
 *
 * Prerequisites:
 * - Chrome must be running with remote debugging: chrome --remote-debugging-port=9222
 * - User must be logged into Facebook Business Manager in that Chrome instance
 *
 * Request body: {} (empty, everything is AI-generated and auto-balanced)
 *
 * Response:
 * {
 *   "success": true,
 *   "page": { pageId: "123", pageName: "Progress Watch", sentiment: "left" },
 *   "balance": { leftCount: 13, rightCount: 3, imbalance: 10 }
 * }
 */
export async function POST(request: NextRequest) {
  try {
    // Environment check - Playwright only works in local development
    if (process.env.NODE_ENV === 'production' && process.env.VERCEL) {
      return NextResponse.json(
        {
          error:
            'Page creation with Playwright is only available in local development. Deploy requires a long-running server or job queue.',
        },
        { status: 503 }
      );
    }

    console.log('\n🎯 Starting smart page creation with auto-balancing...');

    // Step 1: Check current balance to determine which sentiment to create
    console.log('  → Checking current left/right page balance...');
    const balanceService =
      container.resolve<PageBalanceService>('PageBalanceService');
    const balance = await balanceService.getPageBalance();
    const sentimentToCreate = await balanceService.getNextSentimentToCreate();

    console.log(
      `  ℹ️  Current balance: ${balance.leftCount} left, ${balance.rightCount} right (imbalance: ${balance.imbalance})`
    );
    console.log(
      `  ✅ Will create ${sentimentToCreate.toUpperCase()} page to improve balance`
    );

    // Step 2: Fetch existing pages to avoid duplication
    console.log('  → Fetching existing pages from database...');
    const { data: existingPages, error: fetchError } = await supabaseAdmin
      .from('facebook_pages')
      .select('page_name')
      .eq('status', 'active');

    if (fetchError) {
      throw new Error(`Failed to fetch existing pages: ${fetchError.message}`);
    }

    const dbPageNames = existingPages?.map(p => p.page_name) || [];
    console.log(`  ✅ Found ${dbPageNames.length} pages in database`);

    // Also fetch from Facebook API to catch pages that may not be in database
    console.log('  → Fetching existing pages from Facebook API...');
    const businessId = process.env.FACEBOOK_BUSINESS_ID;
    const systemUserToken = process.env.FACEBOOK_SYSTEM_USER_TOKEN;

    if (!businessId || !systemUserToken) {
      throw new Error('Missing Facebook environment variables');
    }

    const fbResponse = await fetch(
      `https://graph.facebook.com/v23.0/${businessId}/owned_pages?fields=name&access_token=${systemUserToken}`
    );
    const fbData = await fbResponse.json();

    const fbPageNames = fbData.data?.map((p: { name: string }) => p.name) || [];
    console.log(`  ✅ Found ${fbPageNames.length} pages in Facebook`);

    // Combine and deduplicate
    const existingPageNames = Array.from(
      new Set([...dbPageNames, ...fbPageNames])
    );
    console.log(
      `  ✅ Total unique pages to avoid: ${existingPageNames.length}`
    );

    // Step 3: Generate single page idea for the needed sentiment - retry if duplicate
    console.log(
      `  → Generating unique ${sentimentToCreate.toUpperCase()} page with AI...`
    );
    const ideaGenerator =
      container.resolve<PageIdeaGenerator>('PageIdeaGenerator');

    let pageIdea: PageIdea | undefined;
    let attempts = 0;
    const maxAttempts = 3;

    while (attempts < maxAttempts) {
      attempts++;
      pageIdea = await ideaGenerator.generatePageIdea(
        existingPageNames,
        sentimentToCreate
      );

      // Check for duplicates (use non-null assertion since generatePageIdea always returns PageIdea)
      const exists = existingPageNames.some(
        name => name.toLowerCase() === pageIdea!.name.toLowerCase()
      );

      if (!exists) {
        console.log(
          `  ✅ Generated: "${pageIdea!.name}" (${pageIdea!.category})`
        );
        break;
      }

      console.warn(
        `  ⚠️  Attempt ${attempts}/${maxAttempts}: Generated duplicate name "${pageIdea!.name}". Retrying...`
      );

      if (attempts === maxAttempts) {
        throw new Error(
          `Failed to generate unique page name after ${maxAttempts} attempts. Please try again.`
        );
      }
    }

    // Ensure pageIdea is defined (TypeScript safety check)
    if (!pageIdea) {
      throw new Error('Failed to generate page idea');
    }

    // Step 4: Connect to Chrome via remote debugging
    console.log('  → Connecting to Chrome (remote debugging on port 9222)...');
    const browser = await chromium
      .connectOverCDP('http://localhost:9222')
      .catch(error => {
        const err = error as Error;
        throw new Error(
          `Failed to connect to Chrome. Make sure Chrome is running with: chrome --remote-debugging-port=9222 (${err.message})`
        );
      });

    try {
      // Get the first context and page
      const contexts = browser.contexts();
      if (contexts.length === 0) {
        throw new Error('No browser contexts available');
      }

      const context = contexts[0];

      // Create a new tab for page creation work (don't interfere with user's current tab)
      console.log('  → Opening new tab for page creation...');
      const page = await context.newPage();
      console.log('  ✅ Connected to Chrome with new tab');

      // Step 5: Create the page via orchestrator
      const orchestrator = container.resolve<PageCreationOrchestrator>(
        'PageCreationOrchestrator'
      );

      console.log(`\n📄 Creating ${sentimentToCreate.toUpperCase()} page...`);
      const result = await orchestrator.createAndCustomizePage(page, {
        name: pageIdea.name,
        category: pageIdea.category,
        description: pageIdea.description,
      });

      if (!result.success || !result.pageId) {
        throw new Error(
          `Failed to create page: ${result.error || 'No page ID returned'}`
        );
      }

      console.log(`✅ Page created: ${result.pageName} (${result.pageId})`);

      // Update page with sentiment_bias
      await supabaseAdmin
        .from('facebook_pages')
        .update({ sentiment_bias: sentimentToCreate })
        .eq('page_id', result.pageId);

      console.log(
        `\n✅ SUCCESS! ${sentimentToCreate.toUpperCase()} page created and customized\n`
      );

      // Close the automation tab on success
      try {
        const contexts = browser.contexts();
        if (contexts.length > 0) {
          const context = contexts[0];
          const pages = context.pages();
          // Close the last page (the one we created)
          if (pages.length > 0) {
            await pages[pages.length - 1].close();
            console.log('  → Closed automation tab');
          }
        }
      } catch (closeError) {
        console.warn('  ⚠️  Error closing tab:', closeError);
      }

      // Get updated balance
      const updatedBalance = await balanceService.getPageBalance();

      return NextResponse.json({
        success: true,
        page: {
          pageId: result.pageId,
          pageName: result.pageName,
          sentiment: sentimentToCreate,
        },
        balance: {
          leftCount: updatedBalance.leftCount,
          rightCount: updatedBalance.rightCount,
          imbalance: updatedBalance.imbalance,
        },
        message: `${sentimentToCreate.toUpperCase()} page created successfully. Balance: ${updatedBalance.leftCount} left, ${updatedBalance.rightCount} right.`,
      });
    } finally {
      // Clean up browser connection
      // Note: We're using connectOverCDP (not launch), so close() just disconnects
      // the connection, it doesn't actually close the user's Chrome instance
      // We DON'T close the tab on error so the user can debug with MCP
      if (browser) {
        try {
          await browser.close();
          console.log('  → Disconnected from Chrome');
        } catch (closeError) {
          console.warn('  ⚠️  Error disconnecting from browser:', closeError);
        }
      }
    }
  } catch (error) {
    const err = error as Error;
    console.error('Page creation error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

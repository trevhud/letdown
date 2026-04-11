#!/usr/bin/env tsx
/**
 * Customize Existing Facebook Pages
 *
 * Takes existing pages from the database and applies full customization:
 * - AI-generated metadata (bio, about, description, contact)
 * - AI-generated images (profile picture, cover photo, featured photos)
 * - Welcome post + 3 initial posts
 *
 * Prerequisites:
 * 1. Pages already exist in database with access tokens
 * 2. Environment variables set (.env.local)
 *
 * Usage:
 *   tsx scripts/customize-existing-pages.ts [page-name]
 *   tsx scripts/customize-existing-pages.ts "Concerned Citizens of America"
 *   tsx scripts/customize-existing-pages.ts  (customizes all pages)
 */

import 'reflect-metadata';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import * as path from 'path';
import { container } from 'tsyringe';
import { PageCreationOrchestrator } from '../src/services/facebook/PageCreationOrchestrator';
import { PageMetadataService } from '../src/services/facebook/PageMetadataService';
import { ReplicateImageGenerator } from '../src/services/images/ReplicateImageGenerator';
import { PageCustomizationService } from '../src/services/facebook/PageCustomizationService';
import { WelcomePostService } from '../src/services/facebook/WelcomePostService';

// Load environment variables from .env.local
dotenv.config({ path: path.join(__dirname, '../.env.local') });

// Verify environment variables
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const REPLICATE_API_KEY = process.env.REPLICATE_API_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('❌ Missing Supabase environment variables');
  process.exit(1);
}

if (!REPLICATE_API_KEY) {
  console.error('❌ Missing REPLICATE_API_KEY environment variable');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

// Register services with dependency injection container
container.register(PageMetadataService, { useClass: PageMetadataService });
container.register(ReplicateImageGenerator, {
  useClass: ReplicateImageGenerator,
});
container.register(PageCustomizationService, {
  useClass: PageCustomizationService,
});
container.register(WelcomePostService, { useClass: WelcomePostService });
container.register(PageCreationOrchestrator, {
  useClass: PageCreationOrchestrator,
});

interface FacebookPageRecord {
  page_id: string;
  page_name: string;
  access_token: string;
  category: string;
  status: string;
}

/**
 * Fetch pages from database
 */
async function fetchPagesFromDatabase(
  pageName?: string
): Promise<FacebookPageRecord[]> {
  let query = supabase
    .from('facebook_pages')
    .select('page_id, page_name, access_token, category, status')
    .eq('status', 'active');

  if (pageName) {
    query = query.eq('page_name', pageName);
  }

  const { data, error } = await query;

  if (error) {
    console.error('❌ Error fetching pages from database:', error.message);
    return [];
  }

  return data || [];
}

/**
 * Main execution function
 */
async function main() {
  console.log('🎨 Facebook Page Customization Script\n');

  // Get page name from command line argument
  const targetPageName = process.argv[2];

  // Fetch pages from database
  const pages = await fetchPagesFromDatabase(targetPageName);

  if (pages.length === 0) {
    if (targetPageName) {
      console.error(`❌ No page found with name: "${targetPageName}"`);
    } else {
      console.error('❌ No active pages found in database');
    }
    process.exit(1);
  }

  console.log(
    `📋 Found ${pages.length} page${pages.length > 1 ? 's' : ''} to customize\n`
  );

  // Get the orchestrator
  const orchestrator = container.resolve(PageCreationOrchestrator);

  // Customize each page
  const results: { success: boolean; pageName: string; error?: string }[] = [];

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    console.log(`\n[${i + 1}/${pages.length}] ${page.page_name}`);

    const result = await orchestrator.customizeExistingPage(
      page.page_id,
      page.page_name,
      page.category,
      page.access_token
    );

    results.push({
      success: result.success,
      pageName: page.page_name,
      error: result.error,
    });

    // Rate limiting between pages
    if (i < pages.length - 1) {
      console.log('\n⏱  Waiting 30 seconds before next page...');
      await new Promise(resolve => setTimeout(resolve, 30000));
    }
  }

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 Summary:');
  console.log(`   Total pages: ${results.length}`);
  console.log(
    `   Successfully customized: ${results.filter(r => r.success).length}`
  );
  console.log(`   Failed: ${results.filter(r => !r.success).length}`);

  const failed = results.filter(r => !r.success);
  if (failed.length > 0) {
    console.log('\n   Failed pages:');
    failed.forEach(f => {
      console.log(`   - ${f.pageName}: ${f.error}`);
    });
  }

  console.log('='.repeat(60) + '\n');
}

// Run the script
main().catch(console.error);

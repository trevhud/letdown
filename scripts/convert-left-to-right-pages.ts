/**
 * Convert left-leaning Facebook pages to right-leaning pages
 *
 * This script:
 * 1. Selects N left-leaning pages from the database
 * 2. Generates new right-leaning metadata (name, description, bio) using AI
 * 3. Updates the page metadata via Facebook Graph API
 * 4. Updates sentiment_bias in database from 'left' to 'right'
 *
 * Run with: npx tsx scripts/convert-left-to-right-pages.ts [count]
 * Example: npx tsx scripts/convert-left-to-right-pages.ts 9
 */

import * as fs from 'fs';
import * as path from 'path';

// Load environment variables from .env.local
const envPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf-8');
  envContent.split('\n').forEach(line => {
    const match = line.match(/^([^=:#]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      const value = match[2].trim();
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  });
}

import { createClient } from '@supabase/supabase-js';
import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';

const GRAPH_API_VERSION = 'v23.0';

interface PageToConvert {
  id: string;
  page_id: string;
  page_name: string;
  category: string;
  access_token: string;
}

// Zod schemas for AI generation
const pageIdeaSchema = z.object({
  name: z
    .string()
    .min(3)
    .max(75)
    .describe('Page name - must be unique, professional, trustworthy'),
  category: z
    .enum([
      'Media/News Company',
      'News & Media Website',
      'Community Organization',
      'Public Figure',
      'Political Organization',
    ])
    .describe('Facebook page category'),
  description: z
    .string()
    .max(255)
    .describe('Short description for page creation (155 chars most important)'),
});

const metadataSchema = z.object({
  bio: z
    .string()
    .max(100)
    .describe('Short bio for page (100 chars max, appears in About section)'),
  about: z
    .string()
    .max(240)
    .describe(
      'Longer about text for page (150-200 chars max, describes mission and purpose)'
    ),
});

// Helper functions
async function generateRightPageIdea(
  existingNames: string[]
): Promise<{ name: string; category: string; description: string }> {
  const existingNamesText =
    existingNames.length > 0
      ? `\n\nEXISTING PAGES (DO NOT DUPLICATE):\n${existingNames.map(n => `- ${n}`).join('\n')}`
      : '\n\nNo existing pages yet.';

  const prompt = `Generate a new Facebook page with a **RIGHT-LEANING** tone for a media literacy project.

REQUIREMENTS:
- Must be COMPLETELY DIFFERENT from existing pages
- Professional, trustworthy name with right-leaning appeal
- Category should be media/news related${existingNamesText}

**RIGHT-LEANING PAGE GUIDELINES:**
- Use STRONG conservative language with clear political signaling
- Keywords: "Patriot", "Freedom", "Liberty", "Truth", "American", "Conservative", "Real", "Uncensored", "Defender"
- Emphasize: traditional values, constitutional rights, exposing mainstream media bias, defending America
- Tone: Bold, uncompromising, standing for truth
- Examples: "The Patriot Post", "Freedom First News", "Real America Report", "Conservative Truth Daily", "Liberty Defender Network"
- Sound like: Breitbart, Daily Wire, Newsmax, The Blaze (but unique names)

Generate:
1. **Name** (3-75 chars): Unique, professional, trustworthy, appeals to right-leaning audience
2. **Category**: MUST be exactly one of these: "Media/News Company", "News & Media Website", "Community Organization", "Public Figure", "Political Organization"
3. **Description** (max 255 chars): Professional tone with right-leaning appeal, mention truth/facts/accountability`;

  const { object } = await generateObject({
    model: anthropic('claude-sonnet-4-5-20250929'),
    schema: pageIdeaSchema,
    prompt,
    temperature: 0.9,
  });

  return object;
}

async function generateMetadata(
  pageName: string,
  category: string,
  pageSlug: string
): Promise<{ bio: string; about: string }> {
  const prompt = `Generate professional metadata for a Facebook page that educates people about media literacy and clickbait.

Page details:
- Name: "${pageName}"
- Category: ${category}
- Landing page: https://let-down.org?source=${pageSlug}

Generate:
1. **Bio** (max 100 chars): Short, punchy description. Mention truth, accountability, or facts. DO NOT mention "media literacy" explicitly.
2. **About** (150-200 chars max, STRICT LIMIT): Professional description of the page's mission. Focus on exposing manipulation tactics and teaching critical thinking. Should sound credible and trustworthy. MUST be 200 characters or less.

Make it sound like a legitimate news organization focused on truth and accountability.`;

  const { object } = await generateObject({
    model: anthropic('claude-sonnet-4-5-20250929'),
    schema: metadataSchema,
    prompt,
    temperature: 0.7,
  });

  return object;
}

async function convertPages() {
  const countArg = process.argv[2];
  const count = countArg ? parseInt(countArg, 10) : 9;

  if (isNaN(count) || count < 1) {
    console.error(
      '❌ Invalid count. Usage: npx tsx scripts/convert-left-to-right-pages.ts [count]'
    );
    process.exit(1);
  }

  console.log(
    `\n🔄 Converting ${count} left-leaning pages to right-leaning pages...\n`
  );

  // Initialize Supabase
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Missing Supabase environment variables');
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  // Get left-leaning pages to convert
  console.log(`📋 Fetching ${count} left-leaning pages...`);
  const { data: pagesToConvert, error: fetchError } = await supabase
    .from('facebook_pages')
    .select('id, page_id, page_name, category, access_token')
    .eq('sentiment_bias', 'left')
    .eq('status', 'active')
    .limit(count);

  if (fetchError) {
    throw new Error(`Failed to fetch pages: ${fetchError.message}`);
  }

  if (!pagesToConvert || pagesToConvert.length === 0) {
    console.log('⚠️  No left-leaning pages found to convert.');
    return;
  }

  console.log(`✅ Found ${pagesToConvert.length} pages to convert:\n`);
  pagesToConvert.forEach((page, i) => {
    console.log(`   ${i + 1}. ${page.page_name} (${page.page_id})`);
  });

  // Get existing page names to avoid duplicates
  const { data: allPages } = await supabase
    .from('facebook_pages')
    .select('page_name')
    .eq('status', 'active');

  const existingNames = allPages?.map(p => p.page_name) || [];

  console.log('\n🤖 Converting pages...\n');

  const results = [];

  for (let i = 0; i < pagesToConvert.length; i++) {
    const page = pagesToConvert[i];
    console.log(
      `\n[${i + 1}/${pagesToConvert.length}] Converting "${page.page_name}"...`
    );

    try {
      // Generate new right-leaning page idea
      console.log('  → Generating right-leaning name and description...');
      const newIdea = await generateRightPageIdea(existingNames);

      console.log(`  → New name: "${newIdea.name}"`);
      console.log(`  → Category: "${newIdea.category}"`);

      // Generate metadata (bio, about)
      console.log('  → Generating page metadata...');
      const pageSlug = generateSlug(newIdea.name);
      const metadata = await generateMetadata(
        newIdea.name,
        newIdea.category,
        pageSlug
      );

      // Update page via Graph API
      console.log('  → Updating Facebook page via Graph API...');

      // Update basic info (name, about, description only - category is complex)
      const updateUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/${page.page_id}`;
      const updateResponse = await fetch(updateUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          access_token: page.access_token,
          name: newIdea.name,
          about: metadata.bio, // Short bio (100 chars)
          description: metadata.about, // Longer description
          // Note: category_list requires category IDs, not names, so we skip it
        }),
      });

      const updateData = await updateResponse.json();

      if (updateData.error) {
        console.error(`  ❌ Facebook API error:`, updateData.error);
        results.push({
          page_name: page.page_name,
          success: false,
          error: updateData.error.message,
        });
        continue;
      }

      console.log('  ✅ Facebook page updated');

      // Update database
      console.log('  → Updating database...');
      const { error: dbError } = await supabase
        .from('facebook_pages')
        .update({
          page_name: newIdea.name,
          category: newIdea.category,
          sentiment_bias: 'right',
        })
        .eq('id', page.id);

      if (dbError) {
        console.error(`  ❌ Database error:`, dbError);
        results.push({
          page_name: page.page_name,
          new_name: newIdea.name,
          success: false,
          error: dbError.message,
        });
        continue;
      }

      console.log(`  ✅ Converted: "${page.page_name}" → "${newIdea.name}"`);

      // Add to existing names to avoid duplicates in next iterations
      existingNames.push(newIdea.name);

      results.push({
        old_name: page.page_name,
        new_name: newIdea.name,
        page_id: page.page_id,
        success: true,
      });

      // Small delay to avoid rate limiting
      if (i < pagesToConvert.length - 1) {
        console.log('  → Waiting 2 seconds...');
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    } catch (error) {
      console.error(`  ❌ Error converting page:`, error);
      results.push({
        page_name: page.page_name,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  // Summary
  console.log('\n\n📊 Conversion Summary\n');
  console.log('═'.repeat(60));

  const successful = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);

  console.log(
    `\n✅ Successful conversions: ${successful.length}/${results.length}\n`
  );
  successful.forEach((r: { old_name: string; new_name: string }) => {
    console.log(`   ✓ ${r.old_name} → ${r.new_name}`);
  });

  if (failed.length > 0) {
    console.log(
      `\n❌ Failed conversions: ${failed.length}/${results.length}\n`
    );
    failed.forEach(
      (r: { page_name?: string; old_name?: string; error: string }) => {
        console.log(`   ✗ ${r.page_name || r.old_name}: ${r.error}`);
      }
    );
  }

  // Check final balance
  const { data: balanceCheck } = await supabase
    .from('facebook_pages')
    .select('sentiment_bias')
    .eq('status', 'active')
    .not('sentiment_bias', 'is', null);

  const leftCount =
    balanceCheck?.filter(p => p.sentiment_bias === 'left').length || 0;
  const rightCount =
    balanceCheck?.filter(p => p.sentiment_bias === 'right').length || 0;

  console.log('\n\n📊 New Balance\n');
  console.log('═'.repeat(60));
  console.log(`   Left pages:  ${leftCount}`);
  console.log(`   Right pages: ${rightCount}`);
  console.log(`   Imbalance:   ${Math.abs(leftCount - rightCount)}`);
  console.log('\n');
}

function generateSlug(pageName: string): string {
  return pageName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

convertPages().catch(error => {
  console.error('\n❌ Fatal error:', error);
  process.exit(1);
});

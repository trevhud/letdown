#!/usr/bin/env tsx
/**
 * Facebook Page Creation & Database Insertion (Fully Automated)
 *
 * Creates Facebook Pages via Playwright automation, gets page access tokens
 * via Graph API using system user token, then inserts into Cloudflare D1.
 *
 * Prerequisites:
 * 1. Logged into Facebook Business Manager in browser
 * 2. Chrome running with remote debugging: chrome --remote-debugging-port=9222
 * 3. System user token with business_management permission in .env.local
 * 4. Wrangler authenticated for Cloudflare D1 (`letdown` database)
 *
 * Usage:
 *   tsx scripts/create-and-save-facebook-pages.ts [page-name] [--limit=N]
 *   npm run create-fb-pages-full -- --limit=2
 */

import dotenv from 'dotenv';
import { chromium, Browser, Page } from 'playwright';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import * as yaml from 'yaml';
import * as fs from 'fs';
import * as path from 'path';
// Unused imports - kept for future use
// import { PageMetadataService } from '../src/services/facebook/PageMetadataService';
// import { ReplicateImageGenerator } from '../src/services/images/ReplicateImageGenerator';
// import { PageCustomizationService } from '../src/services/facebook/PageCustomizationService';
// import { WelcomePostService } from '../src/services/facebook/WelcomePostService';

// Load environment variables from .env.local
dotenv.config({ path: path.join(__dirname, '../.env.local') });

// Types
interface FacebookPage {
  name: string;
  category: string;
  description: string;
  sentiment_bias?: 'left' | 'right'; // Optional - for partisan page creation
}

interface PageConfig {
  pages: FacebookPage[];
}

interface CreatedPage {
  name: string;
  pageId: string;
  accessToken: string;
  category: string;
  sentimentBias?: 'left' | 'right';
  cohort?: 'warmup' | 'link_only';
  createdAt: string;
}

interface ExistingD1Page {
  page_id: string;
  page_name: string;
}

interface CountRow {
  count: number;
}

interface CohortCountRow extends CountRow {
  cohort: 'warmup' | 'link_only';
}

interface SentimentCountRow extends CountRow {
  sentiment_bias: 'left' | 'right';
}

interface CliOptions {
  targetPageName?: string;
  limit?: number;
}

interface FacebookGraphPage {
  id: string;
  name?: string;
  access_token?: string;
}

// Configuration
const YAML_PATH = path.join(__dirname, '../docs/facebook-page-names.yaml');
const GRAPH_API_VERSION = 'v23.0';

// Environment variables
const BUSINESS_ID = process.env.FACEBOOK_BUSINESS_ID;
const SYSTEM_USER_TOKEN = process.env.FACEBOOK_SYSTEM_USER_TOKEN;
const APP_SCOPED_SYSTEM_USER_ID = process.env.FACEBOOK_APP_SCOPED_ID;

if (!BUSINESS_ID) {
  console.error('❌ Missing FACEBOOK_BUSINESS_ID environment variable');
  process.exit(1);
}

if (!SYSTEM_USER_TOKEN) {
  console.error('❌ Missing FACEBOOK_SYSTEM_USER_TOKEN environment variable');
  process.exit(1);
}

if (!APP_SCOPED_SYSTEM_USER_ID) {
  console.error('❌ Missing FACEBOOK_APP_SCOPED_ID environment variable');
  process.exit(1);
}

const BASE_URL = `https://business.facebook.com/latest/settings/pages?business_id=${BUSINESS_ID}`;

// Rate limiting
const DELAY_BETWEEN_PAGES_MS = 60000; // 1 minute

/**
 * Safely format a string value for SQLite / D1 SQL literals
 */
function sqlStr(val: string | null | undefined): string {
  if (val === null || val === undefined) {
    return 'NULL';
  }
  return `'${val.replace(/'/g, "''")}'`;
}

/**
 * Execute a SQL query against remote Cloudflare D1 via Wrangler CLI
 */
function runD1Query<T = Record<string, unknown>>(sql: string): T[] {
  const output = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', 'letdown', '--remote', '--json', '--command', sql],
    {
      encoding: 'utf8',
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, CI: 'true' },
    }
  );

  const parsed = JSON.parse(output.trim()) as Array<{
    results?: T[];
    success?: boolean;
  }>;

  if (!Array.isArray(parsed) || parsed.length === 0) {
    return [];
  }

  return parsed[0].results ?? [];
}

/**
 * Parse CLI arguments supporting optional page name and --limit=N
 */
function parseCliArgs(argv: string[]): CliOptions {
  const options: CliOptions = {};

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--limit=')) {
      const raw = arg.slice('--limit='.length);
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        console.error(
          `❌ Invalid --limit value: "${raw}" (must be a positive integer)`
        );
        process.exit(1);
      }
      options.limit = parsed;
    } else if (arg === '--limit') {
      const raw = argv[++i];
      const parsed = Number(raw);
      if (!raw || !Number.isInteger(parsed) || parsed <= 0) {
        console.error(
          `❌ Invalid --limit value: "${raw ?? ''}" (must be a positive integer)`
        );
        process.exit(1);
      }
      options.limit = parsed;
    } else if (!arg.startsWith('--') && !options.targetPageName) {
      options.targetPageName = arg;
    }
  }

  return options;
}

/**
 * Query existing Facebook pages stored in Cloudflare D1
 */
function getExistingPagesFromD1(): ExistingD1Page[] {
  return runD1Query<ExistingD1Page>(
    'SELECT page_id, page_name FROM facebook_pages;'
  );
}

/**
 * Pick the cohort ('warmup' vs 'link_only') with fewer active pages in D1
 */
function chooseBalancedCohort(): 'warmup' | 'link_only' {
  const rows = runD1Query<CohortCountRow>(
    "SELECT cohort, COUNT(*) AS count FROM facebook_pages WHERE status = 'active' AND cohort IN ('warmup', 'link_only') GROUP BY cohort;"
  );

  let warmupCount = 0;
  let linkOnlyCount = 0;

  for (const row of rows) {
    if (row.cohort === 'warmup') {
      warmupCount = Number(row.count) || 0;
    } else if (row.cohort === 'link_only') {
      linkOnlyCount = Number(row.count) || 0;
    }
  }

  return warmupCount <= linkOnlyCount ? 'warmup' : 'link_only';
}

/**
 * Pick the sentiment_bias ('left' vs 'right') with fewer active pages in D1
 */
function chooseBalancedSentiment(): 'left' | 'right' {
  const rows = runD1Query<SentimentCountRow>(
    "SELECT sentiment_bias, COUNT(*) AS count FROM facebook_pages WHERE status = 'active' AND sentiment_bias IN ('left', 'right') GROUP BY sentiment_bias;"
  );

  let leftCount = 0;
  let rightCount = 0;

  for (const row of rows) {
    if (row.sentiment_bias === 'left') {
      leftCount = Number(row.count) || 0;
    } else if (row.sentiment_bias === 'right') {
      rightCount = Number(row.count) || 0;
    }
  }

  return leftCount <= rightCount ? 'left' : 'right';
}

/**
 * Load page configurations from YAML file
 */
function loadPageConfigs(): FacebookPage[] {
  const fileContent = fs.readFileSync(YAML_PATH, 'utf-8');
  const config: PageConfig = yaml.parse(fileContent);
  return config.pages;
}

/**
 * Wait for specified milliseconds
 */
function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Check if page exists in Graph API
 */
async function waitForPageToExist(
  pageId: string,
  maxRetries = 10
): Promise<boolean> {
  console.log('  → Waiting for page to sync with Graph API...');

  for (let i = 0; i < maxRetries; i++) {
    try {
      const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${pageId}?access_token=${SYSTEM_USER_TOKEN}`;
      const response = await fetch(url);
      const data = await response.json();

      if (!data.error) {
        console.log(`  ✅ Page found in Graph API (attempt ${i + 1})`);
        return true;
      }

      const waitTime = Math.min(5000 * Math.pow(1.5, i), 30000); // Max 30s
      console.log(
        `  ⏱  Page not found yet, waiting ${waitTime / 1000}s (attempt ${i + 1}/${maxRetries})...`
      );
      await delay(waitTime);
    } catch (error) {
      console.warn(`  ⚠️  Error checking page existence:`, error);
      await delay(5000);
    }
  }

  console.error('  ❌ Page not found after maximum retries');
  return false;
}

/**
 * Assign system user to a page with retry logic
 */
async function assignSystemUserToPage(
  pageId: string,
  maxRetries = 5
): Promise<boolean> {
  console.log('  → Assigning system user to page...');

  for (let i = 0; i < maxRetries; i++) {
    try {
      // Wait before attempting
      if (i === 0) {
        console.log(
          '  ⏱  Waiting 60s for page to propagate to Facebook Graph API...'
        );
        console.log(
          '  ℹ️  This is normal - Facebook needs time to sync the new page across their systems'
        );
        await delay(60000);
      } else {
        const waitTime = 5000 * i; // 5s, 10s, 15s, 20s
        console.log(`  ⏱  Waiting ${waitTime / 1000}s before retry...`);
        await delay(waitTime);
      }

      // Note: We skip checking owned_pages because it only returns pages the system user
      // already has access to (chicken-and-egg problem). The page exists in Business Manager
      // (visible in UI), so we just try the assignment directly.
      console.log(
        `  → Attempting system user assignment (attempt ${i + 1}/${maxRetries})...`
      );

      const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${pageId}/assigned_users`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          business: BUSINESS_ID!,
          user: APP_SCOPED_SYSTEM_USER_ID!,
          tasks: JSON.stringify([
            'MANAGE',
            'CREATE_CONTENT',
            'MODERATE',
            'ADVERTISE',
          ]),
          access_token: SYSTEM_USER_TOKEN!,
        }),
      });

      const data = await response.json();

      // Log the raw response for debugging
      console.log(`  → API Response (attempt ${i + 1}):`, JSON.stringify(data));

      if (data.success) {
        console.log('  ✅ System user assigned to page');
        return true;
      }

      if (data.error) {
        console.warn(
          `  ⚠️  Attempt ${i + 1}/${maxRetries}: ${data.error.message} (code: ${data.error.code})`
        );

        // Check if error is transient
        const isTransient =
          data.error.code === 100 || // Invalid parameter
          data.error.code === 803 || // Page doesn't exist yet
          data.error.message?.toLowerCase().includes('does not exist');

        if (isTransient && i < maxRetries - 1) {
          continue;
        }

        if (!isTransient) {
          console.error('  ❌ Non-transient error, stopping retries');
          return false;
        }
      }

      return false;
    } catch (error) {
      console.error(
        `  ❌ Error assigning system user (attempt ${i + 1}):`,
        error
      );
      if (i < maxRetries - 1) {
        await delay(5000 * (i + 1));
      }
    }
  }

  console.error('  ❌ Failed to assign system user after all retries');
  return false;
}

/**
 * Get page access token from Business Manager via Graph API
 */
async function getPageAccessToken(pageId: string): Promise<string | null> {
  try {
    console.log('  → Getting page access token via Graph API...');

    const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${BUSINESS_ID}/owned_pages?fields=id,name,access_token&access_token=${SYSTEM_USER_TOKEN}`;

    const response = await fetch(url);
    const data = await response.json();

    if (data.error) {
      console.error('  ❌ Graph API error:', data.error.message);
      return null;
    }

    // Find the page by ID
    const page = (data.data as FacebookGraphPage[] | undefined)?.find(
      p => p.id === pageId
    );

    if (page && page.access_token) {
      console.log('  ✅ Retrieved page access token');
      return page.access_token;
    }

    console.warn('  ⚠️  Page not found in Business Manager owned pages');
    return null;
  } catch (error) {
    console.error('  ❌ Error getting page access token:', error);
    return null;
  }
}

/**
 * Insert page into Cloudflare D1 database
 */
async function insertPageToDatabase(page: CreatedPage): Promise<boolean> {
  try {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const cohort = chooseBalancedCohort();
    const sentimentBias = page.sentimentBias ?? chooseBalancedSentiment();

    page.cohort = cohort;
    page.sentimentBias = sentimentBias;
    page.createdAt = createdAt;

    const sql = `
INSERT INTO facebook_pages (
  id,
  page_id,
  page_name,
  access_token,
  category,
  sentiment_bias,
  cohort,
  status,
  posts_count,
  posts_today,
  created_at
) VALUES (
  ${sqlStr(id)},
  ${sqlStr(page.pageId)},
  ${sqlStr(page.name)},
  ${sqlStr(page.accessToken)},
  ${sqlStr(page.category)},
  ${sqlStr(sentimentBias)},
  ${sqlStr(cohort)},
  'active',
  0,
  0,
  ${sqlStr(createdAt)}
)
ON CONFLICT(page_id) DO UPDATE SET
  page_name = excluded.page_name,
  access_token = excluded.access_token,
  category = excluded.category,
  sentiment_bias = excluded.sentiment_bias,
  cohort = excluded.cohort,
  status = 'active';
`.trim();

    runD1Query(sql);

    console.log(
      `  ✅ Inserted into Cloudflare D1 (sentiment: ${sentimentBias}, cohort: ${cohort})`
    );
    return true;
  } catch (error) {
    console.error(`  ❌ Failed to insert into D1:`, error);
    return false;
  }
}

/**
 * Create a single Facebook page
 */
async function createFacebookPage(
  page: Page,
  pageConfig: FacebookPage,
  existingPageIds: Set<string>
): Promise<CreatedPage | null> {
  try {
    console.log(`\n📄 Creating page: "${pageConfig.name}"`);

    // Step 1: Navigate to Pages section
    if (!page.url().includes('/settings/pages')) {
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    }

    // Step 2: Click "Add" button with retry logic
    console.log('  → Clicking Add button...');
    let menuAppeared = false;
    let createMenuItem;

    for (let clickAttempt = 0; clickAttempt < 3; clickAttempt++) {
      if (clickAttempt > 0) {
        console.log(
          `  → Retry ${clickAttempt + 1}/3: Clicking Add button again...`
        );
      }

      const addButton = page.getByRole('button', { name: 'Add' });
      await addButton.waitFor({ state: 'visible', timeout: 10000 });
      await addButton.click({ force: true });

      // Wait for menu to appear
      console.log('  → Waiting for menu to appear...');
      await delay(3000);

      // Check if any menu items are visible
      const menuItemCount = await page.locator('[role="menuitem"]').count();
      console.log(`  → Found ${menuItemCount} menu items`);

      if (menuItemCount === 0) {
        console.warn('  ⚠️  No menu appeared after clicking Add button');
        if (clickAttempt < 2) {
          // Try clicking away and retrying
          await page.keyboard.press('Escape');
          await delay(1000);
          continue;
        }
      }

      // Step 3: Try multiple selectors for the menu item
      console.log('  → Looking for "Create a new Facebook Page" option...');

      // Attempt 1: Role-based selector
      createMenuItem = page.getByRole('menuitem', {
        name: /Create a new Facebook Page/,
      });

      let isVisible = await createMenuItem
        .isVisible({ timeout: 2000 })
        .catch(() => false);

      // Attempt 2: Text-based selector
      if (!isVisible) {
        console.log('  → Trying alternative selector (text-based)...');
        createMenuItem = page
          .locator('text=Create a new Facebook Page')
          .first();
        isVisible = await createMenuItem
          .isVisible({ timeout: 2000 })
          .catch(() => false);
      }

      // Attempt 3: Partial text match
      if (!isVisible) {
        console.log('  → Trying alternative selector (partial match)...');
        createMenuItem = page
          .locator('[role="menuitem"]')
          .filter({ hasText: /Facebook Page/ })
          .first();
        isVisible = await createMenuItem
          .isVisible({ timeout: 2000 })
          .catch(() => false);
      }

      if (isVisible) {
        menuAppeared = true;
        break;
      }

      // List what menu items we do see
      if (menuItemCount > 0) {
        console.log('  → Available menu items:');
        const allMenuItems = await page.locator('[role="menuitem"]').all();
        for (let i = 0; i < Math.min(allMenuItems.length, 10); i++) {
          const text = await allMenuItems[i].textContent();
          console.log(`     ${i + 1}. "${text}"`);
        }
      }

      if (clickAttempt < 2) {
        console.log('  → Menu item not found, will retry...');
        await page.keyboard.press('Escape');
        await delay(1000);
      }
    }

    if (!menuAppeared) {
      console.error(
        '  ❌ Could not find "Create a new Facebook Page" menu item after 3 attempts'
      );

      // Take a screenshot for debugging (with shorter timeout)
      try {
        await page.screenshot({
          path: '/tmp/facebook-menu-error.png',
          timeout: 5000,
        });
        console.log('  → Screenshot saved to /tmp/facebook-menu-error.png');
      } catch (screenshotError) {
        console.warn('  ⚠️  Could not take screenshot:', screenshotError);
      }
      return null;
    }

    console.log('  → Found menu item, clicking...');
    await createMenuItem.click();
    await delay(2000);

    // Step 4: Fill page name
    console.log(`  → Filling page name: "${pageConfig.name}"`);
    await page
      .getByRole('textbox', { name: 'Page name' })
      .fill(pageConfig.name);

    // Step 5: Select category
    console.log(`  → Selecting category: "${pageConfig.category}"`);
    const categorySuccess = await selectCategory(page, pageConfig.category);
    if (!categorySuccess) {
      console.log('  ❌ Failed to select category');
      return null;
    }

    // Step 6: Fill bio
    console.log(`  → Filling bio...`);
    await page
      .getByRole('textbox', { name: /Bio.*Optional/ })
      .fill(pageConfig.description);

    // Step 7: Click Next
    console.log('  → Clicking Next...');
    const nextButton = page.getByRole('button', { name: 'Next' });
    await nextButton.waitFor({ state: 'visible', timeout: 5000 });
    await delay(1000);
    await nextButton.click();
    await delay(2000);

    // Step 8: Accept terms
    console.log('  → Accepting terms...');
    const termsCheckbox = page.locator('input[type="checkbox"]').first();
    await termsCheckbox.waitFor({ state: 'visible', timeout: 5000 });
    await termsCheckbox.click();
    await delay(500);

    // Step 9: Create page
    console.log('  → Creating page...');
    await page.getByRole('button', { name: 'Create Page' }).click();

    // Step 10: Wait for success
    console.log('  → Waiting for confirmation...');
    await page.waitForSelector('text=Page created successfully', {
      timeout: 30000,
    });

    // Step 11: Close dialog first
    const doneButtons = page.getByRole('button', { name: 'Done' });
    const doneButton = doneButtons.first();
    await doneButton.click();
    await delay(2000);

    // Step 12: Get page ID from Business Manager API (more reliable)
    let pageId = await getMostRecentlyCreatedPage(
      pageConfig.name,
      existingPageIds
    );

    // Fallback: try to extract from UI if API method fails
    if (!pageId) {
      console.log('  → Falling back to UI extraction...');
      pageId = await extractPageId(page);
    }

    if (!pageId) {
      console.warn('  ⚠️  Page created but ID not found');
      return null;
    }

    console.log(`  ✅ Page created! ID: ${pageId}`);

    // Step 13: Wait for page to exist in Graph API
    const pageExists = await waitForPageToExist(pageId);
    if (!pageExists) {
      console.warn('  ⚠️  Page created but not found in Graph API');
      console.warn(
        '  ⚠️  You will need to manually assign system user in Business Manager'
      );
      return null;
    }

    // Step 14: Assign system user to page
    const assigned = await assignSystemUserToPage(pageId);
    if (!assigned) {
      console.warn('  ⚠️  Failed to assign system user to page');
      console.warn(
        '  ⚠️  You will need to manually assign in Business Manager'
      );
      return null;
    }

    // Wait a moment for assignment to propagate
    await delay(5000);

    // Step 15: Get page access token via Graph API
    const pageAccessToken = await getPageAccessToken(pageId);

    if (!pageAccessToken) {
      console.warn('  ⚠️  Page created but access token not retrieved');
      console.warn(
        '  ⚠️  You will need to manually get the token and insert into database'
      );
      return null;
    }

    return {
      name: pageConfig.name,
      pageId,
      accessToken: pageAccessToken,
      category: pageConfig.category,
      sentimentBias: pageConfig.sentiment_bias,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error(`  ❌ Failed to create page "${pageConfig.name}":`, error);
    return null;
  }
}

/**
 * Select category from dropdown with fallback handling
 */
async function selectCategory(page: Page, category: string): Promise<boolean> {
  try {
    // Click the category combobox to open dropdown
    const categoryCombobox = page.getByRole('combobox', { name: 'Category' });
    await categoryCombobox.waitFor({ state: 'visible', timeout: 5000 });
    await categoryCombobox.click();
    await delay(500);

    // Type the category to filter options
    await categoryCombobox.fill(category.substring(0, 10));
    await delay(1500);

    // Try exact match first
    let categoryOption = page.getByRole('option', {
      name: category,
      exact: true,
    });
    let isVisible = await categoryOption
      .isVisible({ timeout: 1000 })
      .catch(() => false);

    if (!isVisible) {
      // Try case-insensitive partial match
      categoryOption = page.getByRole('option', {
        name: new RegExp(category, 'i'),
      });
      isVisible = await categoryOption
        .isVisible({ timeout: 1000 })
        .catch(() => false);
    }

    if (!isVisible) {
      // Search for individual option items
      const allOptions = await page.getByRole('option').all();
      for (const option of allOptions) {
        const text = await option.textContent();
        if (
          text &&
          text.toLowerCase().includes(category.toLowerCase().substring(0, 10))
        ) {
          console.log(`  → Found matching option: "${text}"`);
          await option.click();
          await delay(500);
          return true;
        }
      }
    }

    if (isVisible) {
      await categoryOption.click();
      await delay(500);
      return true;
    }

    // Fallback to common categories
    console.log('  ⚠️  Exact category not found, trying fallbacks...');
    const fallbackCategories = [
      'Community organization',
      'News & media website',
      'Nonprofit organization',
      'Educational organization',
    ];

    for (const fallback of fallbackCategories) {
      const fallbackOption = page.getByRole('option', {
        name: new RegExp(fallback, 'i'),
      });
      const fallbackVisible = await fallbackOption
        .isVisible({ timeout: 500 })
        .catch(() => false);

      if (fallbackVisible) {
        console.log(`  → Using fallback category: "${fallback}"`);
        await fallbackOption.click();
        await delay(500);
        return true;
      }
    }

    console.error('  ❌ Could not find any matching category option');
    return false;
  } catch (error) {
    console.error(`  ❌ Error selecting category:`, error);
    return false;
  }
}

/**
 * Get the most recently created page from Business Manager
 * This is more reliable than parsing the UI
 */
async function getMostRecentlyCreatedPage(
  pageName: string,
  existingPageIds: Set<string>
): Promise<string | null> {
  try {
    console.log('  → Getting page ID from Business Manager API...');

    // Wait for Facebook to sync the new page
    await delay(5000);

    for (let attempt = 0; attempt < 5; attempt++) {
      const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${BUSINESS_ID}/owned_pages?fields=id,name&access_token=${SYSTEM_USER_TOKEN}`;
      const response = await fetch(url);
      const data = await response.json();

      if (data.error) {
        console.error('  ❌ Graph API error:', data.error.message);
        return null;
      }

      // Find new pages (not in existing set) that match the name
      const newPages = ((data.data as FacebookGraphPage[]) || []).filter(
        p => !existingPageIds.has(p.id!) && p.name === pageName
      );

      if (newPages.length > 0) {
        const pageId = newPages[0].id!;
        console.log(`  ✅ Found page ID: ${pageId}`);
        return pageId;
      }

      console.log(
        `  ⏱  Page not found yet, waiting 5s (attempt ${attempt + 1}/5)...`
      );
      await delay(5000);
    }

    console.warn('  ⚠️  Could not find newly created page in Business Manager');
    return null;
  } catch (error) {
    console.error('  ❌ Error getting page ID:', error);
    return null;
  }
}

/**
 * Extract page ID from the page after creation (fallback method)
 */
async function extractPageId(page: Page): Promise<string | null> {
  try {
    console.log('  → Extracting page ID from UI...');
    await delay(3000);

    // Method 1: Look for "ID: " text
    const idPattern = /ID:\s*(\d+)/;
    const idElement = page.locator('text=/ID:\\s*\\d+/').first();

    if (await idElement.isVisible({ timeout: 5000 }).catch(() => false)) {
      const text = await idElement.textContent();
      const match = text?.match(idPattern);
      if (match) {
        console.log(`  → Found ID in text: ${match[1]}`);
        return match[1];
      }
    }

    // Method 2: Look for link element with just the ID number
    const idLink = page
      .locator('a')
      .filter({ hasText: /^\d{15}$/ })
      .first();
    if (await idLink.isVisible({ timeout: 3000 }).catch(() => false)) {
      const linkText = await idLink.textContent();
      if (linkText && /^\d{15}$/.test(linkText)) {
        console.log(`  → Found ID in link: ${linkText}`);
        return linkText;
      }
    }

    // Method 3: From URL parameter
    await delay(1000);
    const url = page.url();
    const urlMatch = url.match(/selected_asset_id=(\d+)/);
    if (urlMatch) {
      console.log(`  → Found ID in URL: ${urlMatch[1]}`);
      return urlMatch[1];
    }

    console.warn('  ⚠️  Could not extract page ID from UI');
    return null;
  } catch (error) {
    console.error('  ❌ Error extracting page ID:', error);
    return null;
  }
}

/**
 * Save created pages to JSON file for reference
 */
function saveCreatedPages(pages: CreatedPage[]) {
  const outputPath = path.join(
    __dirname,
    '../docs/created-facebook-pages.json'
  );
  const pagesWithoutTokens = pages.map(p => ({
    name: p.name,
    pageId: p.pageId,
    category: p.category,
    sentimentBias: p.sentimentBias,
    cohort: p.cohort,
    createdAt: p.createdAt,
  }));
  fs.writeFileSync(outputPath, JSON.stringify(pagesWithoutTokens, null, 2));
  console.log(`\n📝 Saved ${pages.length} pages to ${outputPath}`);
}

/**
 * Main execution function
 */
async function main() {
  console.log(
    '🚀 Facebook Page Creation & Database Insertion (Fully Automated)\n'
  );

  // Parse CLI arguments (optional page name and/or --limit=N)
  const { targetPageName, limit } = parseCliArgs(process.argv.slice(2));

  // Load configurations
  const allPageConfigs = loadPageConfigs();
  console.log(`📋 Loaded ${allPageConfigs.length} pages from YAML`);

  // Check existing pages in Cloudflare D1
  console.log('🗄️  Checking existing pages in Cloudflare D1...');
  const existingD1Pages = getExistingPagesFromD1();
  const existingD1PageNames = new Set(
    existingD1Pages.map(p => p.page_name.trim().toLowerCase())
  );
  const existingD1PageIds = new Set(existingD1Pages.map(p => p.page_id));
  console.log(`✅ Found ${existingD1Pages.length} existing pages in D1\n`);

  // Filter to specific page if name provided, otherwise skip pages already in D1
  let pageConfigs: FacebookPage[];
  if (targetPageName) {
    const foundPage = allPageConfigs.find(p => p.name === targetPageName);
    if (!foundPage) {
      console.error(`❌ Page "${targetPageName}" not found in YAML file`);
      console.log('\nAvailable pages:');
      allPageConfigs.forEach((p, i) => console.log(`  ${i + 1}. ${p.name}`));
      process.exit(1);
    }
    if (existingD1PageNames.has(foundPage.name.trim().toLowerCase())) {
      console.log(
        `⏭️  Page "${foundPage.name}" already exists in Cloudflare D1 — skipping.\n`
      );
      return;
    }
    pageConfigs = [foundPage];
    console.log(`🎯 Creating single page: "${targetPageName}"\n`);
  } else {
    const remainingPages = allPageConfigs.filter(
      p => !existingD1PageNames.has(p.name.trim().toLowerCase())
    );
    const skippedCount = allPageConfigs.length - remainingPages.length;
    if (skippedCount > 0) {
      console.log(
        `⏭️  Skipping ${skippedCount} page(s) that already exist in D1`
      );
    }
    if (remainingPages.length === 0) {
      console.log(
        '✅ All pages in YAML already exist in Cloudflare D1 — nothing to create.\n'
      );
      return;
    }
    if (limit !== undefined) {
      pageConfigs = remainingPages.slice(0, limit);
      console.log(
        `📋 Creating ${pageConfigs.length} of ${remainingPages.length} remaining page(s) (--limit=${limit})\n`
      );
    } else {
      pageConfigs = remainingPages;
      console.log(`📋 Creating all ${pageConfigs.length} remaining page(s)\n`);
    }
  }

  // Launch browser
  console.log('🌐 Connecting to browser...');
  const browser: Browser = await chromium.connectOverCDP(
    'http://localhost:9222'
  );
  const context = browser.contexts()[0];
  const page = context.pages()[0] || (await context.newPage());

  // Navigate to Pages section
  console.log(`🔗 Navigating to ${BASE_URL}\n`);
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  // Get existing page IDs before starting (Graph API + D1)
  console.log('📋 Fetching existing pages from Graph API...');
  const existingPagesUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/${BUSINESS_ID}/owned_pages?fields=id&access_token=${SYSTEM_USER_TOKEN}`;
  const existingPagesResponse = await fetch(existingPagesUrl);
  const existingPagesData = await existingPagesResponse.json();
  const existingPageIds = new Set<string>([
    ...existingD1PageIds,
    ...(existingPagesData.data || []).map((p: FacebookGraphPage) => p.id),
  ]);
  console.log(`✅ Found ${existingPageIds.size} existing pages\n`);

  // Create pages
  const createdPages: CreatedPage[] = [];
  const failedPages: string[] = [];

  for (let i = 0; i < pageConfigs.length; i++) {
    const config = pageConfigs[i];
    console.log(`\n[${i + 1}/${pageConfigs.length}]`);

    const result = await createFacebookPage(page, config, existingPageIds);

    if (result) {
      // Add to existing set to avoid duplicate detection
      existingPageIds.add(result.pageId);

      // Insert into database
      const inserted = await insertPageToDatabase(result);
      if (inserted) {
        createdPages.push(result);
      } else {
        failedPages.push(config.name);
      }
    } else {
      failedPages.push(config.name);
    }

    // Rate limiting
    if (i < pageConfigs.length - 1) {
      console.log(
        `\n⏱  Waiting ${DELAY_BETWEEN_PAGES_MS / 1000}s before next page...`
      );
      await delay(DELAY_BETWEEN_PAGES_MS);
    }
  }

  // Save results
  saveCreatedPages(createdPages);

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 Summary:');
  console.log(`   Total pages attempted: ${pageConfigs.length}`);
  console.log(`   Successfully created & inserted: ${createdPages.length}`);
  console.log(`   Failed: ${failedPages.length}`);
  if (failedPages.length > 0) {
    console.log(`   Failed pages: ${failedPages.join(', ')}`);
  }
  console.log('='.repeat(60) + '\n');

  // Close browser
  await browser.close();
}

// Run the script
main().catch(console.error);

#!/usr/bin/env tsx
/**
 * Scheduled Facebook Page Ramp-Up (1 page per run)
 *
 * Uses `chrome-cdp` in Trevor's Personal Chrome profile (background tab, never
 * touches downloads/uploads or steals focus) to create the next uncreated page
 * from `docs/facebook-page-names.yaml`, assigns the Meta System User via Graph
 * API, and inserts the Page Access Token into Cloudflare D1 with balanced
 * `cohort` ('warmup' | 'link_only') and `sentiment_bias` ('left' | 'right').
 *
 * Designed to run on a local macOS launchd schedule (e.g. Mon/Wed/Fri) so
 * Meta's page-creation cooldown resets cleanly between runs.
 *
 * Usage:
 *   npm run ramp-up-fb-page
 *   npm run ramp-up-fb-page -- --dry-run
 */

import dotenv from 'dotenv';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import * as yaml from 'yaml';
import { execFileSync } from 'child_process';

const ROOT_DIR = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT_DIR, '.env.local') });

const YAML_PATH = path.join(ROOT_DIR, 'docs/facebook-page-names.yaml');
const GRAPH_API_VERSION = 'v23.0';
const BUSINESS_ID = process.env.FACEBOOK_BUSINESS_ID;
const SYSTEM_USER_TOKEN = process.env.FACEBOOK_SYSTEM_USER_TOKEN;
const APP_SCOPED_ID = process.env.FACEBOOK_APP_SCOPED_ID;
const DRY_RUN = process.argv.includes('--dry-run');

interface YamlPage {
  name: string;
  category: string;
  description: string;
  sentiment_bias?: 'left' | 'right';
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function sqlStr(val: string | null | undefined): string {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function runD1<T = Record<string, unknown>>(sql: string): T[] {
  const out = execFileSync(
    'npx',
    [
      'wrangler',
      'd1',
      'execute',
      'letdown',
      '--remote',
      '--json',
      '--command',
      sql,
    ],
    {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      env: { ...process.env, CI: 'true' },
    }
  );
  const parsed = JSON.parse(out) as Array<{ results?: T[] }>;
  return parsed[0]?.results ?? [];
}

function runCdp(args: string[]): string {
  return execFileSync('chrome-cdp', args, {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    timeout: 30_000,
  }).trim();
}

function notifyMac(title: string, message: string): void {
  try {
    const safeTitle = title.replace(/"/g, '\\"');
    const safeMsg = message.replace(/"/g, '\\"');
    execFileSync('osascript', [
      '-e',
      `display notification "${safeMsg}" with title "${safeTitle}"`,
    ]);
  } catch {
    // Non-fatal if notifications are unavailable
  }
}

async function createPageInBusinessSuite(
  pageConfig: YamlPage
): Promise<{ ok: boolean; reason?: string }> {
  // Check chrome-cdp daemon/browser status first
  try {
    const status = runCdp(['status']);
    if (!status.includes('connected')) {
      return { ok: false, reason: `chrome-cdp not connected: ${status}` };
    }
  } catch (err) {
    return {
      ok: false,
      reason: `Chrome not running or chrome-cdp unavailable: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const url = `https://business.facebook.com/latest/settings/pages?business_id=${BUSINESS_ID}`;
  const tabOut = runCdp(['tab-new', '--new', '--profile=personal', url]);
  const tabId = tabOut.split(/\s+/).pop();
  if (!tabId || !tabId.startsWith('t')) {
    return { ok: false, reason: `Unexpected tab-new output: ${tabOut}` };
  }

  try {
    // Wait for Meta Business Suite hydration
    await sleep(5000);

    // Click top "Add" button
    let clickedAdd = 'false';
    for (let attempt = 0; attempt < 4; attempt++) {
      clickedAdd = runCdp([
        'eval',
        `--tab=${tabId}`,
        `(() => {
          const btn = [...document.querySelectorAll('div[role=button], button')]
            .find(b => b.innerText?.trim() === 'Add' && b.getBoundingClientRect().top < 220);
          btn?.click();
          return !!btn;
        })()`,
      ]);
      if (clickedAdd === 'true') break;
      await sleep(2000);
    }
    if (clickedAdd !== 'true') {
      const snap = runCdp(['snapshot', `--tab=${tabId}`]).slice(0, 600);
      return {
        ok: false,
        reason: `Could not find Add button (logged out or UI changed). Snapshot head: ${snap}`,
      };
    }

    await sleep(1000);

    // Click "Create a new Facebook Page"
    const clickedCreate = runCdp([
      'eval',
      `--tab=${tabId}`,
      `(() => {
        const item = [...document.querySelectorAll('[role=menuitem]')]
          .find(el => el.innerText?.includes('Create a new Facebook Page'));
        item?.click();
        return !!item;
      })()`,
    ]);
    if (clickedCreate !== 'true') {
      return { ok: false, reason: 'Could not find "Create a new Facebook Page" menu item' };
    }

    await sleep(2500);

    // Snapshot modal to get exact aria-refs for Page name, Category, Bio
    const modalSnap = runCdp(['snapshot', `--tab=${tabId}`]);
    const nameRef = modalSnap.match(/textbox "Page name" \[ref=([^\]]+)\]/)?.[1];
    const catRef = modalSnap.match(/combobox "Category" \[ref=([^\]]+)\]/)?.[1];
    const bioRef = modalSnap.match(/textbox "Bio[^"]*" \[ref=([^\]]+)\]/)?.[1];

    if (!nameRef || !catRef) {
      return {
        ok: false,
        reason: `Missing form refs (nameRef=${nameRef}, catRef=${catRef})`,
      };
    }

    runCdp(['fill', `--tab=${tabId}`, `aria-ref=${nameRef}`, pageConfig.name]);
    if (bioRef && pageConfig.description) {
      runCdp([
        'fill',
        `--tab=${tabId}`,
        `aria-ref=${bioRef}`,
        pageConfig.description.slice(0, 100),
      ]);
    }
    runCdp(['fill', `--tab=${tabId}`, `aria-ref=${catRef}`, pageConfig.category]);

    await sleep(2000);

    // Select matching category option
    const catLower = pageConfig.category.toLowerCase();
    const pickedCat = runCdp([
      'eval',
      `--tab=${tabId}`,
      `(() => {
        const opts = [...document.querySelectorAll('[role=option]')];
        const match = opts.find(el => el.innerText?.toLowerCase().includes(${JSON.stringify(catLower)})) || opts[0];
        match?.click();
        return !!match;
      })()`,
    ]);
    if (pickedCat !== 'true') {
      return { ok: false, reason: `Could not select category "${pageConfig.category}"` };
    }

    await sleep(1000);

    // Click Next
    const clickedNext = runCdp([
      'eval',
      `--tab=${tabId}`,
      `(() => {
        const next = [...document.querySelectorAll('div[role=button], button')]
          .find(el => el.innerText?.trim() === 'Next' && !el.getAttribute('aria-disabled'));
        next?.click();
        return !!next;
      })()`,
    ]);
    if (clickedNext !== 'true') {
      return { ok: false, reason: 'Next button remained disabled or missing' };
    }

    await sleep(2000);

    // Agree to Meta Commercial Terms + click Create Page
    runCdp([
      'eval',
      `--tab=${tabId}`,
      `(() => { const cb = document.querySelector('input[type=checkbox]'); cb?.click(); return !!cb; })()`,
    ]);
    await sleep(800);

    const clickedSubmit = runCdp([
      'eval',
      `--tab=${tabId}`,
      `(() => {
        const btn = [...document.querySelectorAll('div[role=button], button')]
          .find(el => el.innerText?.trim() === 'Create Page' && !el.getAttribute('aria-disabled'));
        btn?.click();
        return !!btn;
      })()`,
    ]);
    if (clickedSubmit !== 'true') {
      return { ok: false, reason: 'Create Page submit button remained disabled' };
    }

    // Poll up to 25s for completion, rate-limit, or passkey prompt
    for (let i = 0; i < 10; i++) {
      await sleep(2500);
      const snap = runCdp(['snapshot', `--tab=${tabId}`]);
      if (snap.includes('Page created successfully')) {
        return { ok: true };
      }
      if (snap.includes('created too many Pages recently')) {
        return { ok: false, reason: 'Meta rate limit: created too many Pages recently' };
      }
      if (
        snap.includes('Authenticity Verification') ||
        snap.includes('Use passkey') ||
        snap.includes('Verification Required')
      ) {
        notifyMac(
          'Letdown Page Ramp-Up',
          'Meta Business Suite needs Touch ID / Passkey verification in Personal Chrome.'
        );
        return {
          ok: false,
          reason: 'Meta Authenticity Verification (passkey) required',
        };
      }
      if (snap.includes('Unable to create the Page')) {
        return {
          ok: false,
          reason: 'Meta returned "Unable to create the Page"',
        };
      }
    }

    return { ok: false, reason: 'Timed out waiting for Page creation confirmation' };
  } finally {
    try {
      runCdp(['tab-close', `--tab=${tabId}`]);
    } catch {
      // Ignore if tab already closed
    }
  }
}

async function wireNewPageToD1(pageConfig: YamlPage): Promise<void> {
  // Give Meta Graph API a moment to index the new owned page
  let found: { id: string; name: string; access_token?: string } | undefined;
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${BUSINESS_ID}/owned_pages?fields=id,name,access_token&limit=100&access_token=${SYSTEM_USER_TOKEN}`
    );
    const data = (await res.json()) as {
      data?: Array<{ id: string; name: string; access_token?: string }>;
    };
    found = data.data?.find(
      p => p.name.toLowerCase() === pageConfig.name.toLowerCase()
    );
    if (found) break;
    await sleep(3000);
  }

  if (!found) {
    throw new Error(
      `Page "${pageConfig.name}" was created in UI but not yet visible in owned_pages`
    );
  }

  if (APP_SCOPED_ID) {
    const assignRes = await fetch(
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${found.id}/assigned_users`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          user: APP_SCOPED_ID,
          tasks: JSON.stringify([
            'MANAGE',
            'CREATE_CONTENT',
            'MODERATE',
            'ADVERTISE',
            'ANALYZE',
          ]),
          access_token: SYSTEM_USER_TOKEN!,
        }),
      }
    );
    if (!assignRes.ok) {
      throw new Error(
        `Failed to assign system user: ${assignRes.status} ${await assignRes.text()}`
      );
    }
  }

  let pageToken = found.access_token;
  if (!pageToken) {
    const tokRes = await fetch(
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${found.id}?fields=access_token&access_token=${SYSTEM_USER_TOKEN}`
    );
    const tokData = (await tokRes.json()) as { access_token?: string };
    pageToken = tokData.access_token;
  }
  if (!pageToken) {
    throw new Error(`Could not fetch Page Access Token for ${found.id}`);
  }

  // Auto-balance cohort & sentiment_bias
  const cohorts = runD1<{ cohort: string; c: number }>(
    "SELECT COALESCE(cohort, 'link_only') as cohort, COUNT(*) as c FROM facebook_pages WHERE status = 'active' GROUP BY cohort"
  );
  const warmupCount = cohorts.find(r => r.cohort === 'warmup')?.c ?? 0;
  const linkCount = cohorts.find(r => r.cohort === 'link_only')?.c ?? 0;
  const cohort = warmupCount <= linkCount ? 'warmup' : 'link_only';

  let sentiment: 'left' | 'right' = pageConfig.sentiment_bias ?? 'left';
  if (!pageConfig.sentiment_bias) {
    const sents = runD1<{ sentiment_bias: string; c: number }>(
      "SELECT sentiment_bias, COUNT(*) as c FROM facebook_pages WHERE status = 'active' GROUP BY sentiment_bias"
    );
    const leftCount = sents.find(r => r.sentiment_bias === 'left')?.c ?? 0;
    const rightCount = sents.find(r => r.sentiment_bias === 'right')?.c ?? 0;
    sentiment = leftCount <= rightCount ? 'left' : 'right';
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  runD1(
    `INSERT INTO facebook_pages (
      id, page_id, page_name, access_token, category, status,
      posts_count, posts_today, sentiment_bias, cohort, created_at
    ) VALUES (
      ${sqlStr(id)}, ${sqlStr(found.id)}, ${sqlStr(found.name)}, ${sqlStr(pageToken)},
      ${sqlStr(pageConfig.category)}, 'active', 0, 0,
      ${sqlStr(sentiment)}, ${sqlStr(cohort)}, ${sqlStr(now)}
    )
    ON CONFLICT(page_id) DO UPDATE SET
      access_token = excluded.access_token,
      status = 'active',
      cohort = excluded.cohort;`
  );

  console.log(
    `✅ Saved "${found.name}" (${found.id}) to D1 [cohort=${cohort}, sentiment=${sentiment}]`
  );
}

async function main() {
  console.log(`\n=== Letdown FB Page Ramp-Up (${new Date().toISOString()}) ===`);

  if (!BUSINESS_ID || !SYSTEM_USER_TOKEN) {
    console.error('❌ Missing FACEBOOK_BUSINESS_ID or FACEBOOK_SYSTEM_USER_TOKEN in .env.local');
    process.exit(1);
  }

  const doc = yaml.parse(fs.readFileSync(YAML_PATH, 'utf8')) as {
    pages: YamlPage[];
  };
  const existing = runD1<{ page_name: string }>(
    'SELECT page_name FROM facebook_pages'
  );
  const existingNames = new Set(
    existing.map(r => r.page_name.trim().toLowerCase())
  );

  const nextPage = doc.pages.find(
    p => !existingNames.has(p.name.trim().toLowerCase())
  );

  if (!nextPage) {
    console.log('✅ All pages in docs/facebook-page-names.yaml already exist in D1!');
    return;
  }

  console.log(`🎯 Next page to create: "${nextPage.name}" (${nextPage.category})`);
  if (DRY_RUN) {
    console.log('🧪 --dry-run set, exiting without creating.');
    return;
  }

  const result = await createPageInBusinessSuite(nextPage);
  if (!result.ok) {
    console.warn(`⚠️  Skipped/failed: ${result.reason}`);
    process.exit(result.reason?.includes('rate limit') ? 0 : 1);
  }

  console.log(`🎉 Created "${nextPage.name}" in Meta Business Suite, wiring to D1...`);
  await wireNewPageToD1(nextPage);
}

main().catch(err => {
  console.error('❌ Ramp-up failed:', err);
  process.exit(1);
});

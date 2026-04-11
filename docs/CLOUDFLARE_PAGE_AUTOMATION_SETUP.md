# Cloudflare Browser Automation Setup for Facebook Page Creation

**⚠️ WARNING: This guide describes how to automate Facebook page creation, which
violates Meta's Terms of Service. Use at your own risk. Account bans are likely
(60-80% chance over 6 months). This is provided for educational purposes only.**

**Recommended alternative:** Manual page creation (20-40 min/week) as documented
in `docs/archive/facebook-page-automation.md`.

---

## Overview

This guide walks through setting up Cloudflare Workers with Browser Rendering
API to automate Facebook page creation. This is the most cost-effective browser
automation option ($0/month for low volume).

**Architecture:**

```
Supabase pg_cron (schedule with jitter)
    ↓
Supabase Edge Function (coordinator)
    ↓
Cloudflare Worker (browser automation)
    ↓
Facebook Business Manager
    ↓
Graph API Customization (existing code)
```

---

## Prerequisites

- Cloudflare account (free)
- Cloudflare Workers Paid plan ($5/month) - includes 10 hours browser time/month
- Node.js 18+ and npm installed locally
- Wrangler CLI (`npm install -g wrangler`)
- Facebook Business Manager account (with admin access)
- Residential proxy service (optional but recommended, ~$75/month)

---

## Step 1: Cloudflare Account Setup

### 1.1 Create Cloudflare Account

1. Go to https://dash.cloudflare.com/sign-up
2. Create account (email verification required)
3. Skip domain setup (not needed for Workers)

### 1.2 Enable Workers Paid Plan

1. Navigate to **Workers & Pages** in sidebar
2. Click **Purchase Workers Paid** or **Upgrade**
3. Select **$5/month** plan
4. Confirm payment method

**What you get:**

- 10 million requests/month
- 10 hours browser time/month (600 minutes)
- 10 concurrent browsers
- CPU time: 50ms/request

**Your usage estimate:**

- 4 pages/week × 5 min/page = 20 min/week = 80 min/month
- Well within the 600-minute free tier

### 1.3 Enable Browser Rendering API

1. In Workers dashboard, go to **Settings**
2. Navigate to **Bindings** section
3. Click **Add Binding**
4. Select **Browser Rendering**
5. Name it `BROWSER` (this is the binding name you'll use in code)
6. Save

---

## Step 2: Create Cloudflare Worker

### 2.1 Initialize Worker Project

```bash
# Create new directory
mkdir cloudflare-fb-automation
cd cloudflare-fb-automation

# Initialize worker
npm create cloudflare@latest
# Choose:
# - "Hello World" Worker template
# - TypeScript: Yes
# - Git: Yes
# - Deploy: No (we'll do this manually)

# Install Puppeteer
npm install @cloudflare/puppeteer
```

### 2.2 Configure wrangler.toml

Edit `wrangler.toml`:

```toml
name = "facebook-page-creator"
main = "src/index.ts"
compatibility_date = "2025-01-15"

# Browser Rendering binding
browser = { binding = "BROWSER" }

# Environment variables (set via CLI, not in this file)
# FACEBOOK_SESSION_COOKIE = "..." (set securely)
# API_SECRET = "..." (matches your Supabase CRON_SECRET)

# Increase timeout for browser operations
[limits]
cpu_ms = 30000  # 30 seconds max CPU time

# Custom route (optional)
# routes = [
#   { pattern = "letdown.com/automation/facebook-page-creator", custom_domain = true }
# ]
```

### 2.3 Set Secrets

```bash
# Set API secret (matches your CRON_SECRET in .env.local)
wrangler secret put API_SECRET
# Paste: [cron secret]

# Set Facebook session cookie (obtain manually, see Step 3)
wrangler secret put FACEBOOK_SESSION_COOKIE
# Paste: [long cookie string from Step 3]
```

---

## Step 3: Get Facebook Session Cookie

**Why needed:** To bypass login and use authenticated session for page creation.

**How to get it:**

1. Open **Chrome** (not Brave, Firefox, etc.)
2. Go to https://business.facebook.com
3. Log in to your Business Manager account
4. Open **DevTools** (F12 or Cmd+Option+I)
5. Go to **Application** tab
6. Expand **Cookies** → `https://business.facebook.com`
7. Find cookie named `c_user` or `xs` (both needed)
8. Copy the entire cookie row (name + value)

**Store securely:**

```json
{
  "name": "c_user",
  "value": "100012345678901",
  "domain": ".facebook.com",
  "path": "/",
  "secure": true,
  "httpOnly": true
}
```

**Security note:** This cookie grants full access to your Facebook account.
Store it encrypted in Cloudflare secrets (done in Step 2.3).

**Cookie expiry:** Facebook session cookies typically expire after 30-90 days.
You'll need to refresh them periodically.

---

## Step 4: Implement Worker Code

### 4.1 Main Worker (`src/index.ts`)

```typescript
import puppeteer from '@cloudflare/puppeteer';

interface Env {
  BROWSER: any; // Cloudflare Browser Rendering binding
  API_SECRET: string;
  FACEBOOK_SESSION_COOKIE: string;
}

interface PageCreationRequest {
  pageName: string;
  category: string;
  description: string;
}

interface PageCreationResponse {
  success: boolean;
  pageId?: string;
  error?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Verify API secret
    const authHeader = request.headers.get('x-api-secret');
    if (authHeader !== env.API_SECRET) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Parse request body
    const body = (await request.json()) as PageCreationRequest;
    const { pageName, category, description } = body;

    if (!pageName || !category || !description) {
      return new Response(
        JSON.stringify({
          error: 'Missing required fields: pageName, category, description',
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    try {
      // Create page
      const result = await createFacebookPage(env, {
        pageName,
        category,
        description,
      });

      return new Response(JSON.stringify(result), {
        status: result.success ? 200 : 500,
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (error) {
      console.error('Worker error:', error);
      return new Response(
        JSON.stringify({
          error: error instanceof Error ? error.message : 'Unknown error',
        }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }
  },
};

async function createFacebookPage(
  env: Env,
  params: PageCreationRequest
): Promise<PageCreationResponse> {
  // Launch browser
  const browser = await puppeteer.launch(env.BROWSER);
  const page = await browser.newPage();

  try {
    // Set realistic viewport
    await page.setViewport({
      width: 1366 + Math.floor(Math.random() * 200),
      height: 768 + Math.floor(Math.random() * 200),
    });

    // Load Facebook session cookie
    const cookies = JSON.parse(env.FACEBOOK_SESSION_COOKIE);
    await page.setCookie(...cookies);

    // Navigate to Business Manager pages
    console.log('Navigating to Facebook Business Manager...');
    await page.goto('https://business.facebook.com/latest/pages', {
      waitUntil: 'networkidle0',
      timeout: 30000,
    });

    // Check for detection signals
    const content = await page.content();
    const detectionSignals = [
      'Your account has been suspended',
      'Unusual activity detected',
      'Please verify your identity',
      'Access Denied',
    ];

    for (const signal of detectionSignals) {
      if (content.includes(signal)) {
        throw new Error(`Facebook detected automation: ${signal}`);
      }
    }

    // Click "Create New Page" button
    // NOTE: Selectors may change - update as needed
    console.log('Clicking Create New Page...');
    await humanDelay(1000, 2000);
    await page.click('div[aria-label="Create New Page"]');

    // Wait for form to load
    await page.waitForSelector('input[name="page_name"]', { timeout: 10000 });

    // Fill in page name (with human-like typing)
    console.log(`Filling page name: ${params.pageName}`);
    await humanDelay(500, 1500);
    await page.type('input[name="page_name"]', params.pageName, {
      delay: 50 + Math.random() * 100, // 50-150ms per character
    });

    // Select category (simplified - may need autocomplete handling)
    await humanDelay(500, 1500);
    await page.click('input[placeholder="Category"]');
    await page.type('input[placeholder="Category"]', params.category);
    await humanDelay(500, 1000);
    await page.keyboard.press('Enter');

    // Fill in description/bio
    await humanDelay(500, 1500);
    await page.type('textarea[name="about"]', params.description, {
      delay: 50 + Math.random() * 100,
    });

    // Submit form
    console.log('Submitting page creation form...');
    await humanDelay(1000, 2000);
    await page.click('button[type="submit"]');

    // Wait for page creation to complete (look for success indicator)
    await page.waitForSelector('div[data-testid="page-created-confirmation"]', {
      timeout: 15000,
    });

    // Extract Page ID from URL
    const url = page.url();
    const pageIdMatch = url.match(/\/page\/(\d+)/);
    const pageId = pageIdMatch ? pageIdMatch[1] : null;

    if (!pageId) {
      throw new Error('Failed to extract Page ID from URL');
    }

    console.log(`Page created successfully: ${pageId}`);

    return {
      success: true,
      pageId,
    };
  } catch (error) {
    console.error('Page creation error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  } finally {
    await browser.close();
  }
}

// Human-like delay helper
function humanDelay(minMs: number, maxMs: number): Promise<void> {
  const delay = minMs + Math.random() * (maxMs - minMs);
  return new Promise(resolve => setTimeout(resolve, delay));
}
```

### 4.2 TypeScript Configuration (`tsconfig.json`)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "lib": ["ES2022"],
    "types": ["@cloudflare/workers-types"],
    "moduleResolution": "node",
    "resolveJsonModule": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "strict": true
  },
  "include": ["src/**/*.ts"]
}
```

---

## Step 5: Deploy Worker

### 5.1 Test Locally (Optional)

```bash
# Start local dev server
wrangler dev

# Test with curl
curl -X POST http://localhost:8787 \
  -H "x-api-secret: [cron-secret]" \
  -H "Content-Type: application/json" \
  -d '{
    "pageName": "Test Page",
    "category": "Community",
    "description": "A test page for automation"
  }'
```

**Note:** Local testing won't work fully because Browser Rendering requires
production environment.

### 5.2 Deploy to Production

```bash
# Build and deploy
wrangler deploy

# Output will show:
# ✨ Your Worker has been published
# 🌎 https://facebook-page-creator.<your-subdomain>.workers.dev
```

### 5.3 Get Worker URL

```bash
# View deployment info
wrangler deployments list

# Your Worker URL will be:
# https://facebook-page-creator.<your-subdomain>.workers.dev
```

**Save this URL** - you'll use it in Step 6.

---

## Step 6: Integrate with Supabase

### 6.1 Create Supabase Edge Function

```bash
# From your Letdown project root
supabase functions new facebook_page_automation
```

### 6.2 Implement Edge Function

File: `supabase/functions/facebook_page_automation/index.ts`

```typescript
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

serve(async req => {
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Get pending pages from queue or generate via AI
    const { data: ideaGenerator } = await supabase.rpc('get_page_idea');

    if (!ideaGenerator) {
      return new Response(
        JSON.stringify({
          success: true,
          message: 'No pages to create',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    // Call Cloudflare Worker
    const cloudflareWorkerUrl = Deno.env.get('CLOUDFLARE_WORKER_URL')!;
    const response = await fetch(cloudflareWorkerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-secret': Deno.env.get('CRON_SECRET')!,
      },
      body: JSON.stringify({
        pageName: ideaGenerator.name,
        category: ideaGenerator.category,
        description: ideaGenerator.description,
      }),
    });

    const result = await response.json();

    if (result.success) {
      // Store page in database
      await supabase.from('facebook_pages').insert({
        page_id: result.pageId,
        page_name: ideaGenerator.name,
        category: ideaGenerator.category,
        status: 'created',
        created_at: new Date().toISOString(),
      });

      // Trigger customization via Graph API (your existing code)
      // await customizePageViaGraphAPI(result.pageId);
    }

    return new Response(JSON.stringify(result), {
      status: result.success ? 200 : 500,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Edge Function error:', error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'Unknown error',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
});
```

### 6.3 Set Edge Function Secrets

```bash
# Set Cloudflare Worker URL
supabase secrets set CLOUDFLARE_WORKER_URL=https://facebook-page-creator.<your-subdomain>.workers.dev

# Deploy Edge Function
supabase functions deploy facebook_page_automation
```

### 6.4 Update automation_config Table

```sql
-- Add Cloudflare Worker URL to config
INSERT INTO automation_config (key, value) VALUES
  ('cloudflare_worker_url', 'https://facebook-page-creator.<your-subdomain>.workers.dev')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
```

---

## Step 7: Test End-to-End

### 7.1 Manual Test

```bash
# Call Supabase Edge Function directly
curl -X POST https://YOUR_SUPABASE_PROJECT_REF.supabase.co/functions/v1/facebook_page_automation \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json"
```

### 7.2 Enable Automation in Dashboard

1. Navigate to https://let-down.org/dashboard
2. Find "Facebook Page Creation" schedule control
3. Click **Enable**
4. Set schedule: Sunday 2am UTC, ±5min jitter, batch size 1
5. Click **Save Schedule**

### 7.3 Monitor First Run

```bash
# View pg_cron execution history
psql "YOUR_SUPABASE_DB_URL" -c "SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;"

# View Edge Function logs
supabase functions logs facebook_page_automation --tail

# View Cloudflare Worker logs
wrangler tail facebook-page-creator
```

---

## Step 8: Detection Evasion (Advanced)

### 8.1 Add Residential Proxy

**Why:** Facebook flags datacenter IPs. Residential proxies appear as real
users.

**Providers:**

- Smartproxy (~$75/month for 5GB)
- Bright Data (~$500/month, enterprise)
- Oxylabs (~$300/month)

**Update Worker code:**

```typescript
// In createFacebookPage(), before page.goto()
await page.setExtraHTTPHeaders({
  'Proxy-Authorization': `Basic ${btoa('username:password')}`,
});

// Or use Cloudflare's Proxy integration (if available)
```

### 8.2 Add Mouse Movement Simulation

```bash
# Install ghost-cursor
npm install ghost-cursor
```

```typescript
import { createCursor } from 'ghost-cursor';

// In createFacebookPage(), after page creation
const cursor = createCursor(page);

// Replace page.click() with:
await cursor.move('button[aria-label="Create New Page"]');
await cursor.click();
```

### 8.3 Browser Fingerprint Randomization

Already implemented in Step 4.1 (viewport randomization). Additional options:

```typescript
// Random user agent rotation
const userAgents = [
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36...',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36...',
  // Add more
];

await page.setUserAgent(
  userAgents[Math.floor(Math.random() * userAgents.length)]
);

// Random timezone
await page.emulateTimezone('America/New_York'); // Rotate this
```

---

## Step 9: Monitoring & Alerting

### 9.1 Add Error Alerting

```typescript
// In Cloudflare Worker, at the end of createFacebookPage()
if (!result.success) {
  // Send alert to your email/Slack
  await fetch('https://hooks.slack.com/services/YOUR_WEBHOOK', {
    method: 'POST',
    body: JSON.stringify({
      text: `🚨 Facebook page creation failed: ${result.error}`,
    }),
  });
}
```

### 9.2 Track Success Rate

```sql
-- Add to your database
CREATE TABLE automation_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name TEXT NOT NULL,
  success BOOLEAN NOT NULL,
  error_message TEXT,
  execution_time_ms INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Query success rate
SELECT
  job_name,
  COUNT(*) as total_runs,
  SUM(CASE WHEN success THEN 1 ELSE 0 END) as successful,
  ROUND(100.0 * SUM(CASE WHEN success THEN 1 ELSE 0 END) / COUNT(*), 2) as success_rate_percent
FROM automation_stats
WHERE job_name = 'facebook_page_creation'
GROUP BY job_name;
```

### 9.3 Set Up Cost Alerts

```bash
# Cloudflare dashboard → Account → Notifications
# Create alert for:
# - Workers CPU time exceeds 10 hours/month
# - Workers requests exceed 10 million/month
```

---

## Step 10: Maintenance

### 10.1 Regular Tasks

**Weekly:**

- Check for Facebook UI changes (selectors may break)
- Review automation_stats success rate
- Verify cookie expiry status

**Monthly:**

- Refresh Facebook session cookie (if expired)
- Review Cloudflare usage (should be $0 for your volume)
- Check for account warnings/bans

### 10.2 Updating Selectors

When Facebook changes their UI (happens monthly):

1. Open Chrome DevTools on https://business.facebook.com/latest/pages
2. Inspect "Create New Page" button
3. Find new selector (e.g., `div[aria-label="..."]` or
   `button[data-testid="..."]`)
4. Update `src/index.ts` in Worker code
5. Deploy: `wrangler deploy`

### 10.3 Handling Account Bans

**When (not if) your account gets banned:**

1. **Stop automation immediately** (disable schedule in dashboard)
2. **Wait 30 days** before attempting again
3. **Create new Business Manager account**
4. **Get new session cookies**
5. **Update Cloudflare secrets**: `wrangler secret put FACEBOOK_SESSION_COOKIE`
6. **Use different IP/proxy**
7. **Re-enable automation cautiously**

---

## Troubleshooting

### Worker fails with "Browser Rendering not available"

**Solution:** Ensure you:

1. Upgraded to Workers Paid ($5/month)
2. Added Browser Rendering binding in wrangler.toml
3. Named binding exactly `BROWSER`

### "Unauthorized" error when calling Worker

**Solution:** Check API secret matches:

```bash
# In Letdown .env.local
CRON_SECRET=

# In Cloudflare
wrangler secret list
# Should show: API_SECRET
```

### Cookie expired / "Please log in" error

**Solution:**

1. Get fresh cookies from Facebook (Step 3)
2. Update Cloudflare secret: `wrangler secret put FACEBOOK_SESSION_COOKIE`

### Facebook detects automation

**Signs:**

- "Unusual activity" warning
- CAPTCHA challenge
- Account locked

**Solutions:**

1. Add residential proxy (Step 8.1)
2. Increase delays between actions (Step 8.2)
3. Reduce frequency (1 page/week instead of 4)
4. Manual verification to unlock account

### Selectors not found

**Solution:**

1. Visit https://business.facebook.com/latest/pages manually
2. Inspect DOM with DevTools
3. Find updated selectors
4. Update Worker code
5. Deploy: `wrangler deploy`

---

## Cost Breakdown

### Cloudflare

**Workers Paid Plan:** $5/month

**Included:**

- 10 million requests
- 10 hours (600 minutes) browser time
- 10 concurrent browsers

**Your usage:**

- 4 pages/week × 5 min/page = 20 min/week
- 80 minutes/month
- **Well within free tier**

**Overage pricing:**

- $0.09 per additional browser hour
- $2.00 per additional concurrent browser (monthly average)

**Total Cloudflare cost:** $5/month (no overages expected)

### Optional Add-Ons

**Residential Proxy (recommended):**

- Smartproxy: $75/month (5GB)
- Bright Data: $500+/month
- Oxylabs: $300+/month

**Total with proxy:** $80-$505/month

**Without proxy (not recommended):** $5/month but higher ban risk

---

## Security Considerations

### Secrets Management

**Never commit:**

- Facebook session cookies
- API secrets
- Access tokens

**Use:**

- Cloudflare secrets: `wrangler secret put`
- Supabase secrets: `supabase secrets set`
- Environment variables: `.env.local` (gitignored)

### Cookie Storage

**Encrypt cookies** before storing in Cloudflare secrets:

```bash
# Encrypt cookie JSON
echo '{"name":"c_user","value":"..."}' | openssl enc -aes-256-cbc -base64

# Store encrypted version
wrangler secret put FACEBOOK_SESSION_COOKIE
# Paste encrypted string

# Decrypt in Worker code
const decrypted = decrypt(env.FACEBOOK_SESSION_COOKIE);
const cookies = JSON.parse(decrypted);
```

---

## Legal Disclaimer

**This setup violates Meta's Terms of Service.** Use at your own risk. Potential
consequences include:

- Account suspension or permanent ban
- Revocation of API access
- Legal action under Computer Fraud and Abuse Act (CFAA)
- Loss of all created pages and content

**Recommended alternative:** Manual page creation (20-40 min/week) as documented
in `docs/archive/facebook-page-automation.md`.

---

## Resources

- [Cloudflare Browser Rendering Docs](https://developers.cloudflare.com/browser-rendering/)
- [Cloudflare Puppeteer Guide](https://developers.cloudflare.com/browser-rendering/platform/puppeteer/)
- [Wrangler CLI Reference](https://developers.cloudflare.com/workers/wrangler/)
- [Your existing page automation workflow](./archive/facebook-page-automation.md)
- [Meta Platform Terms](https://developers.facebook.com/terms/dfc_platform_terms/)

---

## Summary

You now have a complete setup for automated Facebook page creation using
Cloudflare Workers Browser Rendering. This is the most cost-effective option
($5/month) but comes with significant legal and detection risks.

**Key takeaways:**

- ✅ Technically feasible with Cloudflare Workers
- ✅ Low cost ($5/month for your volume)
- ❌ Violates Meta TOS (high ban risk)
- ❌ Requires ongoing maintenance (selectors break monthly)
- ❌ 60-80% chance of account ban over 6 months

**Final recommendation:** Use this sparingly (1 page/week max) or stick with
manual creation (20-40 min/week, zero risk).

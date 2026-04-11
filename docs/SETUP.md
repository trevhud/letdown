# Letdown - Manual Setup Guide

This guide walks you through all the manual configuration steps required to get
Letdown running. These are steps you'll need to complete outside of the
codebase.

## Table of Contents

1. [Facebook App Setup](#1-facebook-app-setup)
2. [Supabase Project Setup](#2-supabase-project-setup)
3. [Netlify Deployment Setup](#3-netlify-deployment-setup)
4. [AI Services Setup](#4-ai-services-setup)
5. [Stripe Setup](#5-stripe-setup)
6. [Domain & URL Configuration](#6-domain--url-configuration)
7. [Environment Variables Checklist](#7-environment-variables-checklist)
8. [First Run Verification](#8-first-run-verification)

---

## 1. Facebook App Setup

Since Facebook API is free (unlike X's $200/month), we'll start with Facebook
only.

**IMPORTANT:** This guide uses a Facebook Business Account (not personal) for
professional separation and reduced ban risk.

### Step 1.1: Create Facebook Business Account

1. Go to https://business.facebook.com
2. Click "Create Account"
3. Fill in business details:
   - Business name (your registered entity name)
   - Your name (as business representative)
   - Business email address
4. Click "Next" and complete setup

### Step 1.2: Business Verification (Required)

Meta requires business verification before you can use the API:

1. In Business Manager, go to "Settings" (gear icon)
2. Click "Security Center" > "Start Verification"
3. Provide required documentation:
   - **Business documents:** Articles of incorporation, business license, or tax
     filing (IRS determination letter, etc.)
   - **Business Tax ID:** EIN (if US-based) or equivalent
   - **Business address:** Must match official documents
   - **Business phone number:** For verification call
   - **Proof of address:** Utility bill or bank statement with business
     name/address
4. Upload documents and submit
5. **Wait 1-3 business days** (sometimes up to 5 days) for approval
6. You'll receive email notification when verified

**Note:** You can create the app while verification is pending, but cannot use
it until verified.

### Step 1.3: Create Facebook App (via Business Manager)

1. In Business Manager, go to "Business Settings"
2. Click "Accounts" > "Apps" > "Add" > "Create New App ID"
3. Fill in app details:
   - **App Display Name:** "Letdown Media Literacy"
   - **App Contact Email:** Your business email
   - **Business Portfolio:** Select your business account
4. Click "Create App ID"
5. Select app type: **"Business"**
6. Click "Next" and complete setup

### Step 1.4: Add Products to Your App

1. Go to https://developers.facebook.com/apps and select your app
2. In app dashboard, find "Add Products"
3. Add **"Facebook Login"** - Click "Set Up"
4. Add **"Webhooks"** - Click "Set Up" (for future use)

### Step 1.5: Configure Facebook Login

1. Go to "Facebook Login" > "Settings"
2. Add Valid OAuth Redirect URIs:
   ```
   http://localhost:3000/api/auth/callback/facebook
   https://yourdomain.com/api/auth/callback/facebook
   ```
3. Save changes

### Step 1.6: Get App Credentials

1. In your app, go to "Settings" > "Basic"
2. Copy your **App ID** (this is `FACEBOOK_APP_ID`)
3. Click "Show" next to App Secret and copy it (this is `FACEBOOK_APP_SECRET`)
4. Save these for your `.env.local` file

### Step 1.7: Create Facebook Pages (via Business Manager)

Create Pages owned by your Business Account (not personal account):

1. In Business Manager, go to "Accounts" > "Pages" > "Add" > "Create New Page"
2. Fill in page details:
   - Page name: "Concerned Citizens of USA" (or similar generic name)
   - Category: "Community Organization" or "News & Media Website"
   - Description: Educational content about media literacy
3. Click "Create Page"
4. **Important:** The Page is now owned by your Business Account

**Repeat for multiple pages** if you want account rotation (e.g., "Truth
Matters", "Real News Alert", etc.)

### Step 1.8: Get Page Access Token

This is the most critical step:

1. Go to https://developers.facebook.com/tools/explorer
2. Select your app from the dropdown (top-right)
3. Under "User or Page", select "Get Page Access Token"
4. Select the page you just created
5. Add permissions:
   - `pages_read_engagement`
   - `pages_manage_posts`
   - `pages_manage_metadata`
6. Click "Generate Access Token"
7. **Important:** This token expires in 1-2 hours. Continue to next step
   immediately.

**Note:** If you can't select your page, make sure:

- You're an admin of the page
- The page is owned by your Business Account
- Your app has the Facebook Login product added

### Step 1.9: Convert to Long-Lived Page Token

Short-lived tokens expire in 1-2 hours. Convert to long-lived (60 days):

1. Use the Access Token Tool:
   ```
   https://developers.facebook.com/tools/debug/accesstoken/
   ```
2. Paste your short-lived token, click "Debug"
3. Click "Extend Access Token"
4. Copy the new long-lived token (this is `FACEBOOK_PAGE_ACCESS_TOKEN`)

**Alternative method using curl:**

```bash
curl -X GET "https://graph.facebook.com/v22.0/oauth/access_token?grant_type=fb_exchange_token&client_id=YOUR_APP_ID&client_secret=YOUR_APP_SECRET&fb_exchange_token=YOUR_SHORT_LIVED_TOKEN"
```

**For Production (Never-Expiring Tokens):** After app review approval, you can
generate never-expiring page tokens via System User in Business Manager:

1. Go to Business Settings > Users > System Users
2. Create new system user
3. Assign app and pages to system user
4. Generate token with `pages_manage_posts` permission
5. This token never expires (until revoked)

### Step 1.10: App Review (Required for Production)

To use permissions in production (posts visible to public):

1. Go to your app dashboard > "App Review" > "Permissions and Features"
2. Request these permissions:
   - `pages_manage_posts` - Required to post content
   - `pages_read_engagement` - Required to read metrics
3. Provide:
   - **Detailed description:** "Our educational media literacy app posts
     educational content to our Facebook pages to teach users about media
     manipulation tactics"
   - **Screencast video:** Show your app generating and posting content
   - **Privacy policy URL:** You must publish a privacy policy (required by
     Meta)
   - **Justification:** Explain how each permission is used
4. Submit for review
5. Wait 1-7 days for approval

**For Testing/Development:** Use app in "Development Mode" - only you (as admin)
can see posts. This is fine for initial testing.

### Step 1.11: Get Page ID and Add to Database

You'll need your Page ID to store in the database:

1. **Option A - From Graph API Explorer:**

   ```
   GET https://graph.facebook.com/v22.0/me/accounts?access_token=YOUR_PAGE_TOKEN
   ```

   This returns all pages you manage with their IDs

2. **Option B - From Facebook Page:**
   - Go to your Facebook Page
   - Click "About" in the left sidebar
   - Scroll down to find "Page ID"

3. **Add page to database:**

   ```sql
   INSERT INTO facebook_pages (page_id, page_name, access_token, status)
   VALUES (
     'YOUR_PAGE_ID',                    -- From step above
     'Concerned Citizens of USA',       -- Your page name
     'YOUR_LONG_LIVED_PAGE_TOKEN',      -- From Step 1.9
     'active'
   );
   ```

4. **Run the SQL:**
   - Via Supabase Dashboard: Project > Table Editor > facebook_pages > Insert
     row
   - Or via psql/SQL editor

**Repeat for each page** if you created multiple pages for rotation.

### Step 1.12: Summary - What You Should Have Now

After completing Facebook setup, you should have:

✅ **Business Account** created and verified (or verification pending) ✅
**Facebook App** created via Business Manager ✅ **App ID and Secret** saved in
`.env.local` ✅ **One or more Facebook Pages** owned by Business Account ✅
**Long-lived page access tokens** (60 days) ✅ **Page IDs and tokens** stored in
`facebook_pages` table

**Ready to test?** Once business verification is complete:

1. Your app will work in Development Mode (posts only visible to you)
2. Generate content in the dashboard
3. Approve content
4. Click "Post to Facebook"
5. Verify post appears on your Facebook Page

**For production:** Complete App Review (Step 1.10) to make posts public.

---

## 2. Supabase Project Setup

### Step 2.1: Create Supabase Account

1. Go to https://supabase.com
2. Click "Start your project"
3. Sign up with GitHub (recommended) or email

### Step 2.2: Create New Project

1. Click "New Project"
2. Fill in details:
   - Name: "letdown"
   - Database Password: Generate strong password (save it!)
   - Region: Choose closest to your users (e.g., "us-east-1")
   - Pricing plan: Free (or Pro for production)
3. Click "Create new project"
4. Wait 2-3 minutes for project setup

### Step 2.3: Get Project Credentials

1. Go to "Settings" > "API"
2. Copy these values:
   - **Project URL** (this is `NEXT_PUBLIC_SUPABASE_URL`)
   - **anon public** key (this is `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - **service_role** key (this is `SUPABASE_SERVICE_ROLE_KEY`)
3. **Important:** Keep service_role key secret! Never expose in client code.

### Step 2.4: Get Project Reference

1. Go to "Settings" > "General"
2. Copy **Reference ID** (you'll need this for CLI)

### Step 2.5: Link Local Project to Supabase

In your terminal:

```bash
# Install Supabase CLI if not already installed
brew install supabase/tap/supabase

# Login to Supabase
supabase login

# Link your project
supabase link --project-ref YOUR_REFERENCE_ID

# Enter your database password when prompted
```

### Step 2.6: Enable Required Extensions (Optional)

1. Go to "Database" > "Extensions"
2. Enable if needed:
   - `uuid-ossp` (for UUID generation, usually enabled by default)
   - Other extensions as needed by your application
3. **Note:** Scheduled jobs handled by Netlify Functions, not Supabase

### Step 2.7: Set Up Cron Secret

For secure webhook calls:

1. Go to "Settings" > "Vault"
2. Click "New Secret"
3. Name: `app.cron_secret`
4. Value: Generate a random string (this is your `CRON_SECRET`)
   ```bash
   # Generate random secret
   openssl rand -base64 32
   ```
5. Click "Create Secret"

---

## 3. Netlify Deployment Setup

### Step 3.1: Create Netlify Account

1. Go to https://netlify.com
2. Click "Sign Up"
3. Sign up with GitHub (recommended)

### Step 3.2: Import Project

1. Click "Add new site" > "Import an existing project"
2. Choose "GitHub" and authorize Netlify
3. Select your repository
4. Configure build settings:
   - Framework Preset: "Next.js" (auto-detected)
   - Build Command: `npm run build` (default)
   - Publish Directory: `.next` (default)
   - Functions Directory: `netlify/functions` (for scheduled functions)
5. **Don't deploy yet** - we need to add environment variables first

### Step 3.3: Add Environment Variables

In Netlify site settings:

1. Go to "Site configuration" > "Environment variables"
2. Add each variable (see Section 7 for complete list)
3. All variables apply to all deploy contexts by default
4. Mark sensitive variables (tokens, secrets) as "Sensitive" to hide values

### Step 3.4: Deploy

1. Click "Deploy site"
2. Wait for deployment to complete (~2-3 minutes)
3. Copy your production URL (e.g., `letdown.netlify.app`)

### Step 3.5: Set Up Scheduled Functions

Netlify's scheduled functions replace traditional cron jobs:

1. In your project root, create `netlify.toml`:

   ```toml
   [functions]
     directory = "netlify/functions"

   [[plugins]]
     package = "@netlify/plugin-nextjs"
   ```

2. Create scheduled function file: `netlify/functions/scheduled-generate.mts`

   ```typescript
   import { schedule } from '@netlify/functions';

   export const handler = schedule('0 */6 * * *', async () => {
     const response = await fetch(
       `${process.env.URL}/api/cron/generate-and-post`,
       {
         headers: {
           Authorization: `Bearer ${process.env.CRON_SECRET}`,
         },
       }
     );
     return { statusCode: 200 };
   });
   ```

3. Install required package:

   ```bash
   npm install @netlify/functions
   ```

4. Commit and push - Netlify auto-detects and sets up the schedule

### Step 3.6: Configure Custom Domain (Optional)

1. Go to "Domain management" > "Add a domain"
2. Enter your custom domain
3. Follow DNS configuration instructions:
   - Add CNAME record pointing to your Netlify subdomain
   - Or use Netlify DNS (easier, automatic HTTPS)
4. Wait for DNS propagation (5-30 minutes)
5. Netlify automatically provisions SSL certificate

---

## 4. AI Services Setup

### Step 4.1: Anthropic API Key

For text generation with Claude:

1. Go to https://console.anthropic.com
2. Sign up or log in
3. Go to "API Keys"
4. Click "Create Key"
5. Name: "Letdown Production"
6. Copy the key (this is `ANTHROPIC_API_KEY`)
7. **Add credits:** Go to "Billing" and add at least $5-10 to start

**Pricing:**

- Claude 3.7 Sonnet: ~$3 per million input tokens, ~$15 per million output
  tokens
- Estimated cost: ~$0.01 per headline + explainer

### Step 4.2: Replicate API Key

For image generation:

1. Go to https://replicate.com
2. Sign up or log in
3. Go to "Account" > "API Tokens"
4. Copy your default token or create new one (this is `REPLICATE_API_KEY`)
5. **Add credits:** Go to "Billing" and add at least $10

**Pricing:**

- Most image models: ~$0.08 per image
- Estimated cost: ~$0.08 per post

### Step 4.3: Alternative: OpenAI (Optional)

If you prefer OpenAI:

1. Go to https://platform.openai.com
2. Sign up or log in
3. Go to "API Keys"
4. Click "Create new secret key"
5. Copy the key (this is `OPENAI_API_KEY`)
6. Add billing: Go to "Settings" > "Billing"

---

## 5. Stripe Setup

### Step 5.1: Create Stripe Account

1. Go to https://stripe.com
2. Click "Sign up"
3. Complete business registration

### Step 5.2: Get API Keys

1. Go to https://dashboard.stripe.com/apikeys
2. **For testing:** Use test mode keys
   - Copy "Publishable key" (this is `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`)
   - Copy "Secret key" (this is `STRIPE_SECRET_KEY`)
3. **For production:** Toggle to "Live mode" and copy live keys

### Step 5.3: Set Up Webhook

This is critical for donation tracking:

1. Go to https://dashboard.stripe.com/webhooks
2. Click "Add endpoint"
3. Endpoint URL: `https://yourdomain.com/api/donate/webhook`
4. Select events to listen to:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
5. Click "Add endpoint"
6. Copy the "Signing secret" (this is `STRIPE_WEBHOOK_SECRET`)

### Step 5.4: Configure Products (Optional)

You can create preset donation amounts:

1. Go to "Products"
2. Click "Add product"
3. Create products for $5, $25, $50, $100
4. Set to "One-time payment"

---

## 6. Domain & URL Configuration

### Step 6.1: Set Base URL

In your `.env.local` and Netlify environment variables:

```env
NEXT_PUBLIC_URL=https://letdown.netlify.app
# Or your custom domain:
# NEXT_PUBLIC_URL=https://letdown.org
```

### Step 6.2: Update Facebook Redirect URIs

1. Go back to Facebook App settings
2. Update OAuth redirect URIs with your production domain
3. Save changes

### Step 6.3: Update Stripe Webhook URL

1. Go to Stripe webhooks
2. Edit your webhook endpoint
3. Update URL to production domain
4. Save changes

---

## 7. Environment Variables Checklist

Create `.env.local` in your project root with these values:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# AI Services
ANTHROPIC_API_KEY=sk-ant-api...
REPLICATE_API_KEY=r8_...

# Optional: OpenAI (if not using Anthropic)
# OPENAI_API_KEY=sk-...

# Facebook (App credentials only - page tokens are in database)
FACEBOOK_BUSINESS_ID=your_business_id
FACEBOOK_APP_ID=your_app_id
FACEBOOK_APP_SECRET=your_app_secret
FACEBOOK_SYSTEM_USER_ID=your_system_user_id
FACEBOOK_APP_SCOPED_ID=your_app_scoped_id
FACEBOOK_SYSTEM_USER_TOKEN=your_system_user_token
# Note: Page access tokens and page IDs are stored in the facebook_pages table,
# not in environment variables. This allows for account rotation.

# X/Twitter (optional, add later when budget allows)
# X_API_KEY=...
# X_API_SECRET=...
# X_BEARER_TOKEN=...

# Stripe
STRIPE_SECRET_KEY=sk_test_... (or sk_live_... for production)
STRIPE_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_... (or pk_live_...)

# App Configuration
NEXT_PUBLIC_URL=https://letdown.netlify.app
CRON_SECRET=

# Optional: Error Monitoring
# NEXT_PUBLIC_SENTRY_DSN=...
```

**Netlify Environment Variables:**

Add ALL of the above to Netlify as well:

1. Go to Netlify site > Site configuration > Environment variables
2. Add each variable
3. Variables apply to all deploy contexts automatically

---

## 8. First Run Verification

### Step 8.1: Local Development Test

```bash
# Install dependencies
npm install

# Run locally
npm run dev

# Open http://localhost:3000
```

### Step 8.2: Test Database Connection

```bash
# Run migrations
supabase db push

# Generate types
supabase gen types typescript --linked > supabase/types.ts

# Verify tables exist
supabase db diff
```

### Step 8.3: Test AI Integration

1. Navigate to `/test-ai` in your browser
2. Enter a test topic (e.g., "climate change")
3. Click "Generate"
4. Verify:
   - Headline is generated
   - Image URL is returned
   - Explainer text is created
   - Content is stored in database

### Step 8.4: Test Facebook Posting

```bash
# Test Facebook API connection
curl -X GET "https://graph.facebook.com/v22.0/me?access_token=YOUR_PAGE_TOKEN"

# Should return your page info
```

Or use the test page in your app (create one if needed).

### Step 8.5: Test Donation Flow

1. Go to `/donate` or your landing page
2. Click donation button
3. Complete checkout with Stripe test card:
   - Card number: `4242 4242 4242 4242`
   - Expiry: Any future date
   - CVC: Any 3 digits
4. Verify donation appears in Supabase `donations` table
5. Check Stripe webhook logs for `checkout.session.completed` event

### Step 8.6: Set Up Automated Posting

Once everything works:

1. Run the Supabase cron migration:

   ```bash
   supabase db push
   ```

2. Verify cron job exists:

   ```sql
   SELECT * FROM cron.job;
   ```

3. Test webhook manually:

   ```bash
   curl -X POST https://letdown.netlify.app/api/cron/generate-and-post \
     -H "Authorization: Bearer YOUR_CRON_SECRET"
   ```

4. Monitor first automated run (check logs in Netlify Functions tab)

---

## 9. Troubleshooting Common Issues

### Facebook Issues

**"Invalid OAuth access token"**

- Token expired (they last 60 days max)
- Regenerate long-lived token (Step 1.8)

**"This endpoint requires the 'pages_manage_posts' permission"**

- App not approved for production use
- Use Development Mode with test users, OR
- Submit app for review (Step 1.10)

**"Page not found"**

- Wrong Page ID
- Page access token doesn't have access to this page
- Verify page ownership

### Supabase Issues

**"relation does not exist"**

- Migrations not applied
- Run: `supabase db push`

**"permission denied for table"**

- Using anon key instead of service_role key
- Check which key you're using in your code

**Scheduled function not running**

- Check Netlify Functions tab for logs
- Verify `netlify/functions/scheduled-generate.mts` exists
- Ensure `@netlify/functions` package is installed
- Check CRON_SECRET is set in environment variables

### Netlify Issues

**Build fails**

- Check environment variables are set in Site configuration
- Verify all required env vars exist
- Check build logs in Deploys tab for specific errors
- Ensure `netlify.toml` is properly configured

**Function timeout**

- Free tier: 10s timeout
- Pro tier ($19/month): 26s timeout
- Background functions (Pro): Up to 15 minutes
- Consider using background functions for long operations

**Scheduled function not running**

- Verify `netlify/functions/scheduled-generate.mts` exists
- Check function logs in Functions tab
- Ensure `@netlify/functions` package is installed
- Verify cron syntax in schedule() call

### AI Issues

**Anthropic API error**

- Out of credits (add more in console)
- Rate limit exceeded (reduce posting frequency)
- Invalid API key (regenerate)

**Replicate timeout**

- Image generation takes 10-30 seconds
- Increase API timeout
- Consider caching image generation

---

## 10. Production Readiness Checklist

Before going live:

- [ ] Facebook App approved for production (or using Development Mode with
      limited users)
- [ ] Facebook Business verification complete (if required)
- [ ] Supabase on paid plan (for better performance)
- [ ] Netlify on Pro plan or higher (for longer function timeouts & background
      functions)
- [ ] All API keys are PRODUCTION keys (not test)
- [ ] Stripe webhook uses LIVE mode keys
- [ ] Custom domain configured (optional but recommended)
- [ ] Error monitoring set up (Sentry or similar)
- [ ] Analytics configured (Netlify Analytics or similar)
- [ ] Privacy policy published
- [ ] Terms of service published
- [ ] Legal disclaimer on landing page
- [ ] Monitoring dashboard set up
- [ ] Alert system configured (for errors, API limits, costs)

---

## 11. Ongoing Maintenance

### Daily

- Monitor dashboard for errors
- Check API costs (Anthropic, Replicate)
- Review Facebook posting success rate
- Check for account restrictions/bans

### Weekly

- Review analytics and adjust CONFIG values
- Update topic blacklist if needed
- Check donation conversion rates
- Optimize underperforming content

### Monthly

- Renew Facebook page access tokens (if needed)
- Review and optimize costs
- Update content generation prompts based on performance
- Backup database

---

## 12. Scaling to Other Platforms

When ready to add X (Twitter) or other platforms:

1. Get API access and credentials
2. Implement ISocialMediaPoster interface
3. Register new service in DI container
4. Add to CONFIG.POSTING.platforms
5. No other code changes needed!

**Example: Adding X later**

```typescript
// 1. Create XPoster.ts implementing ISocialMediaPoster
// 2. Register in di-container.ts
container.register<ISocialMediaPoster>('XPoster', {
  useClass: XPoster,
});

// 3. Update config
CONFIG.POSTING.platforms = ['facebook', 'x'];

// That's it! System automatically uses both platforms.
```

---

## Support & Resources

- **Supabase Docs:** https://supabase.com/docs
- **Netlify Docs:** https://docs.netlify.com
- **Netlify Functions:** https://docs.netlify.com/functions/overview/
- **Netlify Scheduled Functions:**
  https://docs.netlify.com/functions/scheduled-functions/
- **Facebook Graph API:** https://developers.facebook.com/docs/graph-api
- **Anthropic API:** https://docs.anthropic.com
- **Replicate Docs:** https://replicate.com/docs
- **Stripe Docs:** https://stripe.com/docs

For project-specific issues, see README.md or open a GitHub issue.

---

**You're all set!** 🚀

Once you've completed all these steps, your Letdown instance should be fully
operational and ready to start educating people about media manipulation.

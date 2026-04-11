# Scripts Directory

Automation and utility scripts for the Letdown project.

## Facebook Page Creation Automation

### Overview

The `create-and-save-facebook-pages.ts` script fully automates Facebook Page
creation through a single end-to-end workflow:

1. **Creates pages** via Playwright browser automation
2. **Retrieves access tokens** via Facebook Graph API
3. **Inserts pages into database** with tokens ready for posting

### Prerequisites

1. **Install Dependencies:**

   ```bash
   npm install
   ```

2. **Install Playwright Browsers:**

   ```bash
   npx playwright install chromium
   ```

3. **Facebook Business Account:**
   - Must have a verified Facebook Business Account
   - Must be logged into Facebook Business Manager in your browser
   - Business ID should be updated in the script if different from default

4. **System User Token:**
   - Create a System User in Facebook Business Manager
   - Grant `business_management` permission
   - Generate access token and add to `.env.local` as
     `FACEBOOK_SYSTEM_USER_TOKEN`

5. **Supabase Configuration:**
   - Set `NEXT_PUBLIC_SUPABASE_URL` in `.env.local`
   - Set `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`

6. **Browser Remote Debugging:** The script connects to an existing Chrome/Brave
   instance via Chrome DevTools Protocol (CDP).

   **For Chrome:**

   ```bash
   /Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome --remote-debugging-port=9222
   ```

   **For Brave:**

   ```bash
   /Applications/Brave\ Browser.app/Contents/MacOS/Brave\ Browser --remote-debugging-port=9222
   ```

### Usage

**Create all pages from YAML:**

```bash
tsx scripts/create-and-save-facebook-pages.ts
```

**Create a single page:**

```bash
tsx scripts/create-and-save-facebook-pages.ts "Page Name"
```

### What It Does

For each page, the script automatically:

1. ✅ **Creates the page** via Playwright automation in Facebook Business
   Manager
2. ✅ **Extracts the page ID** from the success dialog
3. ✅ **Gets page access token** by calling Graph API with system user token
4. ✅ **Inserts into Supabase** with all data ready for posting

**No manual steps required!**

### Configuration

#### Page Definitions

Pages are defined in `/docs/facebook-page-names.yaml`:

```yaml
pages:
  - name: 'Page Name'
    category: 'Community Organization'
    description: 'Page description and bio'
```

#### Environment Variables

Required in `.env.local`:

```bash
# Facebook
FACEBOOK_SYSTEM_USER_TOKEN=EAATHKgFD93w...
FACEBOOK_APP_ID=
FACEBOOK_APP_SECRET=

# Supabase
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
```

#### Script Settings

Edit `create-and-save-facebook-pages.ts` to modify:

- `BUSINESS_ID`: Your Facebook Business ID (default: `YOUR_FACEBOOK_BUSINESS_ID`)
- `DELAY_BETWEEN_PAGES_MS`: Milliseconds between page creations (default:
  `60000` = 1 minute)
- `YAML_PATH`: Path to page configuration file

### Output

The script produces:

1. **Facebook Pages** created in Business Manager
2. **Database Records** in `facebook_pages` table with access tokens
3. **JSON File:** `docs/created-facebook-pages.json` (for reference)

Example database record:

```sql
page_id: "810215378840199"
page_name: "Concerned Citizens of America"
access_token: "EAATHKgFD93w..."
category: "News & media website"
status: "active"
```

### Rate Limiting

The script includes built-in rate limiting:

- **Default:** 1 page per minute
- **Purpose:** Avoid triggering Facebook's spam detection
- **Recommendation:** Don't create more than 10 pages per session

### Error Handling

The script handles common errors:

- **Category mismatch:** Falls back to alternative categories
- **Token retrieval failure:** Logs error and skips database insertion
- **Page creation failure:** Logs error and continues with next page
- **Database insertion:** Uses upsert to avoid duplicates

### Troubleshooting

#### "Browser not connected" error

- Ensure browser is running with `--remote-debugging-port=9222`
- Check that port 9222 is not in use by another process

#### "Missing FACEBOOK_SYSTEM_USER_TOKEN" error

1. Go to Facebook Business Manager
2. Business Settings → Users → System Users
3. Create or select system user
4. Generate new token with `business_management` permission
5. Add to `.env.local`

#### Category selection fails

- The script tries exact matches first, then falls back to:
  1. Community organization
  2. News & media website
  3. Nonprofit organization
  4. Educational organization

#### Access token not retrieved

- Check that system user has access to the Business Manager
- Verify the token has `business_management` permission
- The page may still be created but won't be inserted into database

### How to Get System User Token

1. **Create System User:**
   - Go to [Facebook Business Settings](https://business.facebook.com/settings)
   - Users → System Users → Add
   - Name it (e.g., "Letdown API")

2. **Assign to Business Manager:**
   - Select the system user
   - Assign to your Business Manager account
   - Grant "Admin" access

3. **Generate Token:**
   - Click "Generate New Token"
   - Select your app
   - Grant permissions: `business_management`, `pages_manage_posts`,
     `pages_read_engagement`
   - Copy the token (it never expires!)

4. **Add to Environment:**
   ```bash
   FACEBOOK_SYSTEM_USER_TOKEN=EAATHKgFD93w...
   ```

### Next Steps After Creation

Pages are now ready to use! The script has already:

- ✅ Created pages in Facebook Business Manager
- ✅ Retrieved access tokens
- ✅ Inserted into `facebook_pages` database table

**You can now:**

1. Use Letdown's posting service to post content
2. Monitor page performance in the dashboard
3. Create more pages by running the script again

### Documentation

- **Process Documentation:** `/docs/facebook-page-automation.md`
- **Setup Guide:** `/docs/SETUP.md`
- **Page Definitions:** `/docs/facebook-page-names.yaml`

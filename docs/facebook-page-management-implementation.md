# Facebook Page Management Integration - Implementation Plan

## Overview

Build a complete Facebook page management system into the Letdown dashboard with
automatic syncing between Facebook Business Manager and the database.

## Current State (Updated 2025-10-06)

- ✅ Created 4 pages with full automation (IDs redacted for security)
- ✅ All 4 pages fully customized with AI-generated content
- ✅ All pages in database with access tokens
- ✅ Working end-to-end automation script:
  `scripts/create-and-save-facebook-pages.ts`
- ✅ Page customization system fully implemented
- ✅ Dashboard UI with one-click page creation and customization
- ✅ Database schema ready (`facebook_pages` table)
- ✅ System user assignment automated via Graph API
- ⏳ 16 pages remaining to create from YAML

## Architecture

### Data Flow

```
Facebook Business Manager (source of truth)
    ↓ (Graph API sync)
Supabase Database (facebook_pages table)
    ↓ (API routes)
Dashboard UI (read/create operations)
    ↓ (Playwright automation)
Facebook Business Manager (create new pages)
```

### Sync Strategy

1. **One-way sync FROM Facebook TO database** (Facebook is source of truth)
2. **Automatic sync triggers:**
   - Dashboard page load (with 5-minute cache)
   - After creating new page
   - Manual "Sync Now" button
   - Daily cron job (optional)
3. **Sync operations:**
   - Add new pages from Facebook
   - Update existing pages (name, category, access_token)
   - Mark removed pages as `status='disabled'`

---

## Key Learnings from Implementation

### System User Authentication

- **Canonical ID vs App-Scoped ID**: System users have two IDs
  - Canonical ID: (shown in Business Manager UI)
  - App-Scoped ID: (required for API operations)
  - Get app-scoped ID via: `GET /{business_id}/system_users`
  - Store as: `FACEBOOK_APP_SCOPED_ID` environment variable

### Page Assignment Flow

1. Create page via Playwright
2. Extract page ID from success dialog
3. **Assign system user to page** (critical step):
   ```bash
   POST /{page_id}/assigned_users
   user={app_scoped_system_user_id}
   tasks=["MANAGE","CREATE_CONTENT","MODERATE","ADVERTISE"]
   ```
4. Wait 2 seconds for assignment to propagate
5. Get page access token from `/{business_id}/owned_pages`

### Graph API Permissions Required

- `business_management` - Access owned_pages endpoint
- `pages_manage_metadata` - Update page info, profile pic, cover photo
- `pages_manage_posts` - Upload photos for cover image
- `pages_show_list` - List pages
- `pages_read_engagement` - Read page data

---

## AI Content Generation Strategy

### Profile Picture Generation

**Tool**: Replicate (Ideogram V2 or Flux) **Prompt Template**:

```
Professional logo for "{page_name}", a {category}.
Clean, modern design suitable for social media profile picture.
Minimalist, high contrast, recognizable at small sizes.
Square format, centered composition.
```

**Specifications**:

- Size: 720×720px (will display as circle)
- Format: PNG for logos, JPG for photos
- Style: Professional, trustworthy, non-partisan

### Cover Photo Generation

**Tool**: Replicate (SDXL or Ideogram V2) **Prompt Template**:

```
Professional Facebook cover photo for "{page_name}", a {category}.
Wide landscape banner, 16:9 aspect ratio.
Clean, modern design. {theme_specific_details}.
No text overlay, safe margins for mobile.
```

**Specifications**:

- Size: 820×360px (16:9 ratio)
- Format: PNG preferred
- Style: Cohesive with profile picture

### Text Content Generation

**Tool**: Vercel AI SDK (Anthropic Claude 3.7 Sonnet) **Prompt Template**:

```
Generate metadata for a Facebook page called "{page_name}"
in the "{category}" category.

Mission: This is part of a media literacy project that uses
provocative headlines to educate people about clickbait and fake news.

Generate:
1. Bio (max 255 chars): Short, compelling description
2. About section (max 500 chars): Longer description of mission
3. Description (max 500 chars): What the page does
4. Email: contact@letdown.org
5. Phone: +1-555-TRUTH-01 (555-878-8401)
6. Website: https://letdown.org/{page_slug}

Tone: Professional, trustworthy, educational, non-partisan.
Avoid political language. Focus on media literacy and critical thinking.
```

### Content Variation

Each page should have unique content to avoid:

- Facebook detecting duplicate pages
- Looking automated/fake
- All pages having identical branding

**Strategy**: Vary prompts based on:

- Page name/category
- Left vs right political lean (for balance)
- Specific topic focus (healthcare, economy, environment, etc.)

---

## Page Legitimacy Requirements (Research-Based)

### Critical Requirements (Must-Have Before Publishing)

Based on comprehensive research of Facebook's platform guidelines and best
practices, these elements are **essential** for page credibility:

#### 1. Visual Elements

- ✅ **Profile Picture**: 720×720px minimum (displays as circle)
  - PNG format for logos to avoid pixelation
  - JPG for photo-style images
  - Important elements centered to avoid cropping
  - Already have: Replicate image generation service

- ✅ **Cover Photo**: 820×360px optimal (16:9 ratio)
  - 851×315px for fastest loading (Facebook spec)
  - JPG preferred, under 100KB file size
  - Safe zone: Keep critical content in center 820×360px area
  - Left portion partially covered by profile picture
  - Already have: Replicate image generation service

- ⏳ **Featured Photos**: 3-5 additional images
  - Show variety and authenticity
  - Mix of content types
  - Supports formats: JPEG, BMP, PNG, GIF, TIFF
  - Maximum 10MB per file (recommend under 1MB)
  - Need to implement: Upload to Featured section

#### 2. Complete Metadata

- ⏳ **About Section**: 100 characters maximum
  - Compelling, concise description
  - First impression is critical
  - Need to implement: AI generation + Graph API update

- ⏳ **Business Description**: 255 characters maximum
  - First 155 characters show in preview (most critical)
  - Pack punch in opening line
  - Need to implement: AI generation + Graph API update

- ✅ **Categories**: Up to 3 total
  - Primary category (required) - already set during creation
  - 2 additional categories recommended
  - Shapes discoverability
  - Need to implement: Set additional categories via Graph API

- ⏳ **Contact Information**:
  - Phone: +1-555-TRUTH-01 (555-878-8401)
  - Email: contact@letdown.org
  - Website: https://letdown.org/{page_slug}
  - WhatsApp: Optional
  - Need to implement: Graph API update

- ⏳ **Business Hours**: Set appropriate schedule
  - Can mark as "always open" for digital-only pages
  - Shows professionalism
  - Need to implement: Graph API update

- ⏳ **Physical Address**: If applicable
  - Not required for digital-only organizations
  - Can add mailing address for credibility
  - Optional for our use case

#### 3. Initial Content (Highly Recommended)

- ⏳ **Welcome/Pinned Post**: 2-4x more impressions than regular posts
  - Include business details and mission
  - Explain what page will share
  - Inviting, personal opening line
  - Include visuals (images/videos)
  - Strong call-to-action
  - Update weekly/monthly for re-engagement
  - Need to implement: Create and pin via Graph API

- ⏳ **2-3 Initial Posts**: Avoid empty page appearance
  - Varied content types (text, images, mixed media)
  - Show activity and legitimacy
  - Establish posting pattern
  - Need to implement: Create posts via Graph API

#### 4. Trust Signals (Long-Term)

- ⏳ **Username/Handle** (@username): Creates vanity URL
  - Requires 24 page likes first (prerequisite)
  - Alphanumeric (A-Z, 0-9) and periods only
  - No domain extensions (.com, .org)
  - Can only be changed ONCE - choose carefully
  - Manual step after likes accumulated

- ⏳ **Call-to-Action Button**: "Learn More" or "Sign Up"
  - Endpoint: `POST /{page_id}/call_to_actions`
  - Permission: `pages_manage_cta` (requires app review)
  - Available types: BOOK_NOW, REQUEST_QUOTE, CALL_NOW, DONATE_NOW, MESSAGE,
    SIGN_UP, LEARN_MORE
  - Need to implement: After Page Public Content Access feature approved

- ⏳ **Verification Badge**: Blue or Meta Verified
  - Traditional blue badge: Very restrictive, requires:
    - Complete profile with About, photos, at least one post
    - 3+ months page age
    - No recent changes to key details
    - External validation (news articles, verified socials)
    - Official website linking to/from page
  - Meta Verified (paid): $14.99/month starting
    - More accessible for legitimate brands
    - Provides impersonation protection
    - Enhanced support and visibility
  - Long-term goal after pages are established

### Priority Order for Implementation

#### Phase 1: Critical (Must-Have Before First Post)

1. ✅ Profile picture (720×720px, PNG for logos)
2. ✅ Cover photo (820×360px, JPG preferred)
3. ✅ Primary category selection
4. ✅ Business description (compelling 155 characters)
5. ✅ Contact information (website, phone, email)
6. ✅ About section completed
7. ✅ Page published (`is_published: true`)

#### Phase 2: High Priority (Complete Within First Week)

8. ✅ Business hours set
9. ✅ Welcome/pinned post with visuals and CTA (pinning requires manual action)
10. ✅ 2-3 additional posts (varied content types)
11. ⏳ All 3 category slots filled (only primary category set)
12. ✅ Featured photos section (3-5 images)

#### Phase 3: Medium Priority (Complete Within First Month)

13. ⏳ Call-to-action button configured (after app review)
14. ⏳ Services section populated (if applicable)
15. ⏳ Photo album(s) created
16. ⏳ Regular posting cadence established
17. ⏳ Consistent posting schedule (daily or every other day)

#### Phase 4: Long-Term (Ongoing)

18. ⏳ Accumulate 24 likes for username eligibility
19. ⏳ Set username/handle (after likes acquired)
20. ⏳ Update pinned post weekly/monthly
21. ⏳ Build to 3+ months age (for verification)
22. ⏳ Run Facebook ads (helps with verification)
23. ⏳ Build external validation (news mentions, verified socials)
24. ⏳ Apply for verification (Meta Verified or traditional)

### What We Already Have

✅ Replicate image generation service
(`src/services/images/ReplicateImageGenerator.ts`) ✅ Vercel AI content
generation service (`src/services/content/VercelAIContentGenerator.ts`) ✅ Page
creation automation with system user assignment ✅ Database insertion workflow
✅ Profile picture and cover photo generation capability ✅ **Page Metadata
Generator** (`src/services/facebook/PageMetadataService.ts`) ✅ **Page Idea
Generator** (`src/services/facebook/PageIdeaGenerator.ts`) ✅ **Welcome Post
Generator** (`src/services/facebook/WelcomePostService.ts`) ✅ **Page
Customization Service** (`src/services/facebook/PageCustomizationService.ts`) ✅
**Page Creation Orchestrator**
(`src/services/facebook/PageCreationOrchestrator.ts`) ✅ Dashboard UI at
`/dashboard/facebook-pages` ✅ API routes for page creation and customization

### Services Implemented

#### ✅ AI Services:

1. **PageIdeaGenerator** - Generates unique page names/categories avoiding
   duplicates
2. **PageMetadataService** - Generates bio (100 chars) and about (300 chars)
3. **WelcomePostService** - Generates welcome post + 3 initial posts with
   hashtags
4. **ReplicateImageGenerator** (Extended) - Added methods for:
   - Profile pictures (720×720px)
   - Cover photos (820×360px)
   - Featured photos (3-5 images)

#### ✅ Graph API Functions (PageCustomizationService):

1. **Photo Upload**: `uploadPhoto(pageId, imageUrl, caption?, published?)`
   - Parameters: `url`, `published`, `caption`, `no_story`
   - Returns: Photo ID for reference

2. **Cover Photo Setting**: `setCoverPhoto(pageId, photoId)`
   - Upload photo first, then designate as cover
   - Uses photo ID from upload response

3. **Profile Picture Setting**: `setProfilePicture(pageId, imageUrl)`
   - Uploads via `POST /{page_id}/picture`
   - Direct API endpoint (no workaround needed)

4. **Metadata Update**: `updatePageMetadata(pageId, metadata)`
   - Fields: `about`, `description`, `phone`, `emails`, `website`, `hours`
   - Hardcoded phone: `YOUR_BUSINESS_PHONE` (E.164 format, no + sign)
   - Hardcoded website: `https://let-down.org?source={slug}`

5. **Post Creation and Pinning**: `createPost()`, `pinPost()`
   - Creates posts with optional images
   - Pinning via API not supported - graceful failure with try-catch

6. **Featured Photos Upload**: `uploadFeaturedPhotos(pageId, imageUrls)`
   - Uploads 3-5 images to Featured section

7. **Call-to-Action Button** (Not Yet Implemented)
   - Requires `pages_manage_cta` permission
   - Requires Page Public Content Access feature approval

### Graph API Endpoints Reference

All endpoints use Graph API v23.0 (latest stable as of 2025):

**Photo Operations:**

- Upload: `POST /v23.0/{page_id}/photos`
  - Parameters: `url` (image URL), `published` (boolean), `caption`, `no_story`
- Album creation: `POST /{page_id}/albums`
- Photo to album: `POST /{album_id}/photos`

**Page Metadata:**

- Update: `POST /v23.0/{page_id}`
  - Fields: `about`, `description`, `phone`, `emails`, `website`, `hours`,
    `single_line_address`, `contact_address`

**Posts:**

- Create: `POST /v23.0/{page_id}/feed`
  - Parameters: `message`, `link`, `published`
- Pin: `POST /v23.0/{page_id}` with `pinned_post` field

**Call-to-Action:**

- Create/Update: `POST /v23.0/{page_id}/call_to_actions`
- Delete: `DELETE /v23.0/{page_id}/call_to_actions`

### Rate Limits & Best Practices

**Platform Rate Limits:**

- Formula: Calls within one hour = 200 × Number of Users
- Applies to application and user access tokens
- Monitor via headers: `X-App-Usage`, `X-Business-Use-Case-Usage`

**Best Practices:**

- One call per second generally safe
- Spread queries evenly over time
- Use filters to limit data response size
- Check usage headers proactively
- Stop making calls when limit reached
- Batch requests reduce network overhead (not rate limit consumption)

**Special Considerations:**

- Page creation: ~10 pages before throttling (use 2-second delays)
- Each batch request call counts separately toward limits

### Automation Restrictions

**Profile Picture Limitation:**

- No direct API endpoint for setting profile pictures
- Workaround: Upload photo + redirect with `?makeprofile=1`
- May require manual intervention for initial setup

**Username Limitation:**

- Cannot be set until 24 likes acquired
- Only one change allowed - choose carefully
- May require manual setup or delayed automation

**Verification:**

- Cannot automate verification applications
- Manual review process by Facebook
- 3+ month page age recommended
- No recent changes to key details before applying

**Permissions:**

- All page management permissions require app review
- Hierarchical dependencies (e.g., `pages_manage_posts` requires
  `pages_read_engagement` + `pages_show_list`)
- Page Public Content Access feature required for some operations

### Implementation Sequence

#### ✅ Stage 1: Metadata Generation (AI) - COMPLETE

1. ✅ Created `PageMetadataService.ts`
2. ✅ Created `PageIdeaGenerator.ts` for unique page names
3. ✅ Extended `ReplicateImageGenerator.ts`:
   - `generateProfilePicture(pageName, category)`
   - `generateCoverPhoto(pageName, category)`
   - `generateFeaturedPhotos(pageName, category, count)`

#### ✅ Stage 2: Graph API Integration - COMPLETE

1. ✅ Created `PageCustomizationService.ts` with methods:
   - `uploadPhoto()`
   - `setCoverPhoto()`
   - `setProfilePicture()`
   - `updatePageMetadata()`
   - `createPost()`
   - `pinPost()` (graceful failure - API doesn't support)
   - `uploadFeaturedPhotos()`
2. ✅ Error handling and retry logic added
3. ✅ Rate limit monitoring via response headers

#### ✅ Stage 3: Welcome Content - COMPLETE

1. ✅ Created `WelcomePostService.ts`
2. ✅ Generates welcome post with CTA
3. ✅ Generates 3 initial posts with hashtags
4. ✅ Welcome post created (manual pinning required)

#### ✅ Stage 4: Integration - COMPLETE

1. ✅ Created `PageCreationOrchestrator.ts`:
   - `createAndCustomizePage()` - Full creation flow
   - `customizeExistingPage()` - Customize already-created pages
   - Shared private methods for DRY code
2. ✅ Created API routes:
   - `/api/facebook/pages/create` - One-click page creation
   - `/api/facebook/pages/customize` - Re-customize existing pages
3. ✅ Created dashboard UI at `/dashboard/facebook-pages`
4. ✅ Progress logging for each step
5. ✅ Error handling with graceful failures

#### ✅ Stage 5: Testing - COMPLETE

1. ✅ Tested with 4 existing pages
2. ✅ All metadata visible on Facebook
3. ✅ Images display correctly (profile, cover, featured)
4. ✅ Posts created successfully
5. ✅ Error scenarios handled gracefully

### Complete Page Setup Checklist

When a page is created, the automation does:

- [x] Create page via Playwright
- [x] Extract page ID from success dialog
- [x] Assign system user to page
- [x] **Generate AI content:**
  - [x] Generate bio (100 chars)
  - [x] Generate about section (300 chars)
  - [x] Set contact info (phone: `YOUR_BUSINESS_PHONE`, email, website with tracking)
  - [x] Set business hours
- [x] **Generate AI images:**
  - [x] Generate profile picture (720×720px)
  - [x] Generate cover photo (820×360px)
  - [x] Generate 3 featured photos
- [x] **Upload images:**
  - [x] Upload profile picture
  - [x] Upload cover photo
  - [x] Upload featured photos
- [x] **Update metadata:**
  - [x] Set about section (bio - 100 chars)
  - [x] Set description (about - 300 chars)
  - [x] Set contact info (hardcoded)
  - [x] Set business hours
  - [ ] Set additional categories (only primary category set)
- [x] **Create initial content:**
  - [x] Generate and post welcome message
  - [x] Generate and post 3 initial posts with hashtags
  - [ ] Pin welcome post (requires manual action - API doesn't support)
- [x] Get page access token
- [x] Insert into database

**After 24+ likes accumulated (manual/automated):**

- [ ] Set username/handle (@username)
- [ ] Set call-to-action button (if app review approved)

**After 3+ months of activity:**

- [ ] Apply for verification (Meta Verified or traditional)

---

## Phase 1: Sync Strategy & API Routes

### 1.1 Sync Pages from Facebook to Database

**API Route:** `app/api/facebook/sync-pages/route.ts`

**Graph API Endpoint:**

```
GET /{business_id}/owned_pages?fields=id,name,category,access_token
```

**Business ID:** `{your_business_id}`

**Algorithm:**

```typescript
1. Fetch all pages from Facebook Graph API
2. For each Facebook page:
   a. Check if exists in database (by page_id)
   b. If exists: UPDATE name, category, access_token
   c. If not exists: INSERT new row
3. Find pages in database NOT in Facebook response
   a. Mark as status='disabled'
4. Return sync summary:
   - added: number
   - updated: number
   - disabled: number
   - total: number
```

**Response Format:**

```json
{
  "success": true,
  "summary": {
    "added": 5,
    "updated": 2,
    "disabled": 1,
    "total": 8
  },
  "timestamp": "2025-10-05T12:34:56.789Z"
}
```

**Caching:**

- Store last sync timestamp in memory or Redis
- Skip sync if last sync < 5 minutes ago
- Return cached results with `cached: true` flag

---

### 1.2 Create New Page (AI-Powered)

**API Route:** `app/api/facebook/create-page/route.ts`

**Request Body:**

```json
{
  "name": "Truth Matters Network",
  "category": "News & Media Website"
}
```

**Flow:**

```typescript
1. Validate input
   - name: required, 1-255 chars, unique in DB
   - category: required, must be valid Facebook category

2. Check for duplicates
   - Query database for existing page with same name
   - Return error if duplicate exists

3. Generate AI content (Vercel AI SDK)
   - Generate bio/description (Anthropic Claude)
   - Generate about section
   - Generate contact info suggestions

4. Generate AI images (Replicate)
   - Generate profile picture (square, 720×720px)
   - Generate cover photo (16:9, 820×360px)
   - Upload to temporary storage/CDN

5. Launch Playwright automation
   - Connect to browser (CDP)
   - Navigate to Business Manager
   - Create page via UI automation
   - Extract page_id from success dialog

6. Assign system user to page
   - POST /{page_id}/assigned_users
   - Use app-scoped system user ID
   - Grant MANAGE, CREATE_CONTENT, MODERATE, ADVERTISE permissions

7. Set page metadata (Graph API)
   a. Upload profile picture: POST /{page_id}/picture
   b. Upload cover photo: POST /{page_id}/photos then POST /{page_id} with cover
   c. Update about/description: POST /{page_id}
   d. Add contact info: POST /{page_id} (email, phone, website)

8. Get page access token
   - GET /{business_id}/owned_pages?fields=access_token
   - Find page by ID in response

9. Insert into database
   - Insert row into facebook_pages table
   - Include AI-generated metadata
   - Set status='active', posts_count=0, posts_today=0

10. Return success
    - Include page_id, access_token
    - Include full page object with metadata
```

**Response Format:**

```json
{
  "success": true,
  "page": {
    "id": "uuid-here",
    "page_id": "{page_id}",
    "page_name": "Truth Matters Network",
    "category": "News & Media Website",
    "status": "active",
    "created_at": "2025-10-05T12:34:56.789Z"
  }
}
```

**Error Handling:**

```json
{
  "success": false,
  "error": {
    "code": "DUPLICATE_PAGE_NAME",
    "message": "A page with this name already exists"
  }
}
```

**Error Codes:**

- `DUPLICATE_PAGE_NAME`: Page name already exists in database
- `PLAYWRIGHT_TIMEOUT`: Automation timed out
- `CATEGORY_NOT_FOUND`: Invalid category
- `TOKEN_FETCH_FAILED`: Could not get access token
- `DATABASE_ERROR`: Failed to insert into database

---

### 1.3 List Pages from Database

**API Route:** `app/api/facebook/pages/route.ts`

**Query Parameters:**

- `status` (optional): Filter by status (active, banned, rate_limited, disabled)
- `limit` (optional): Pagination limit (default: 50)
- `offset` (optional): Pagination offset (default: 0)

**SQL Query:**

```sql
SELECT
  id,
  page_id,
  page_name,
  category,
  status,
  posts_count,
  posts_today,
  last_post_at,
  created_at
FROM facebook_pages
WHERE status = COALESCE($1, status)
ORDER BY created_at DESC
LIMIT $2 OFFSET $3
```

**Response Format:**

```json
{
  "success": true,
  "pages": [
    {
      "id": "uuid-here",
      "page_id": "{page_id}",
      "page_name": "Concerned Citizens of America",
      "category": "News & media website",
      "status": "active",
      "posts_count": 0,
      "posts_today": 0,
      "last_post_at": null,
      "created_at": "2025-10-05T12:34:56.789Z"
    }
  ],
  "total": 1,
  "limit": 50,
  "offset": 0
}
```

---

## Phase 2: Dashboard UI

### 2.1 Facebook Pages Dashboard

**File:** `app/dashboard/facebook/pages/page.tsx`

**Layout:**

```
┌─────────────────────────────────────────────────────┐
│ Facebook Pages                   [Sync] [+ Create]  │
├─────────────────────────────────────────────────────┤
│ ┌────────┐ ┌────────┐ ┌────────┐                   │
│ │Total: 8│ │Active:7│ │Banned:1│                   │
│ └────────┘ └────────┘ └────────┘                   │
├─────────────────────────────────────────────────────┤
│ Name          | ID      | Category | Posts | Status │
│───────────────┼─────────┼──────────┼───────┼────────│
│ Concerned...  | 8102... | News     | 0     | 🟢     │
│ Truth Matt... | 1234... | News     | 5     | 🟢     │
│ Real News...  | 5678... | Community| 12    | 🔴     │
└─────────────────────────────────────────────────────┘
```

**Components:**

```tsx
<PageHeader>
  <h1>Facebook Pages</h1>
  <SyncButton onClick={handleSync} loading={syncing} />
  <CreatePageButton onClick={openModal} />
</PageHeader>

<StatsCards>
  <StatCard label="Total Pages" value={totalPages} />
  <StatCard label="Active" value={activePages} color="green" />
  <StatCard label="Banned/Disabled" value={inactivePages} color="red" />
</StatsCards>

<PageListTable
  pages={pages}
  onRefresh={fetchPages}
  loading={loading}
/>
```

**Data Fetching:**

```tsx
// Server Component (initial load)
export default async function FacebookPagesPage() {
  const pages = await getPages();
  return <PageListClient initialPages={pages} />;
}

// Client Component (real-time updates)
('use client');
function PageListClient({ initialPages }) {
  const [pages, setPages] = useState(initialPages);

  const handleSync = async () => {
    const result = await fetch('/api/facebook/sync-pages', {
      method: 'POST',
    });
    await fetchPages(); // Refresh list
  };
}
```

---

### 2.2 Create Page Modal

**File:** `app/dashboard/facebook/pages/_components/CreatePageModal.tsx`

**Form Fields:**

```tsx
<form onSubmit={handleSubmit}>
  <Input
    label="Page Name"
    name="name"
    required
    placeholder="Truth Matters Network"
    maxLength={255}
  />

  <Select
    label="Category"
    name="category"
    required
    options={FACEBOOK_CATEGORIES}
  />

  <Checkbox
    label="Generate AI images and content"
    name="useAI"
    checked={true}
    disabled={true}
    helperText="Profile picture, cover photo, and page description will be generated automatically"
  />

  <Button type="submit" disabled={creating}>
    {creating ? 'Creating Page...' : 'Create Page'}
  </Button>
</form>
```

**Category Options:**

```typescript
const FACEBOOK_CATEGORIES = [
  'Community Organization',
  'News & Media Website',
  'Nonprofit Organization',
  'Educational Organization',
];
```

**Note**: AI generation is always enabled. The checkbox is shown for
transparency but disabled.

**Progress States:**

```tsx
{
  status === 'generating_content' && (
    <Progress>
      <Spinner />
      <p>Generating page description and metadata with AI...</p>
    </Progress>
  );
}

{
  status === 'generating_images' && (
    <Progress>
      <Spinner />
      <p>Creating profile picture and cover photo...</p>
      <p className="text-sm text-gray-500">This may take 30-60 seconds</p>
    </Progress>
  );
}

{
  status === 'creating' && (
    <Progress>
      <Spinner />
      <p>Creating page in Facebook Business Manager...</p>
    </Progress>
  );
}

{
  status === 'assigning_user' && (
    <Progress>
      <Spinner />
      <p>Assigning system user to page...</p>
    </Progress>
  );
}

{
  status === 'uploading_images' && (
    <Progress>
      <Spinner />
      <p>Uploading profile picture and cover photo...</p>
    </Progress>
  );
}

{
  status === 'setting_metadata' && (
    <Progress>
      <Spinner />
      <p>Setting page description and contact info...</p>
    </Progress>
  );
}

{
  status === 'fetching_token' && (
    <Progress>
      <Spinner />
      <p>Getting page access token...</p>
    </Progress>
  );
}

{
  status === 'saving' && (
    <Progress>
      <Spinner />
      <p>Saving to database...</p>
    </Progress>
  );
}

{
  status === 'success' && (
    <Success>
      <CheckIcon />
      <h3>Page Created Successfully!</h3>
      <p>
        {createdPage.page_name} (ID: {createdPage.page_id})
      </p>
      <div className="mt-4 text-sm">
        <p>✅ Profile picture set</p>
        <p>✅ Cover photo set</p>
        <p>✅ Page description set</p>
        <p>✅ Contact info added</p>
      </div>
      <Button onClick={closeModal} className="mt-4">
        Done
      </Button>
    </Success>
  );
}

{
  status === 'error' && (
    <Error>
      <ErrorIcon />
      <h3>Failed to Create Page</h3>
      <p>{error.message}</p>
      {error.step && <p className="text-sm">Failed at: {error.step}</p>}
      <Button onClick={retry}>Retry</Button>
    </Error>
  );
}
```

---

### 2.3 Page List Table Component

**File:** `app/dashboard/facebook/pages/_components/PageListTable.tsx`

**Columns:**

- Page Name (link to Facebook)
- Page ID (copyable)
- Category
- Posts Today
- Total Posts
- Status (badge with color)
- Actions (dropdown menu)

**Status Badge Colors:**

- `active`: Green 🟢
- `rate_limited`: Yellow 🟡
- `banned`: Red 🔴
- `disabled`: Gray ⚪

**Actions Menu:**

- View on Facebook
- Edit Settings (future)
- Disable Page
- Delete from Database (soft delete)

---

## Phase 3: Supporting Infrastructure

### 3.1 Shared Automation Logic

**File:** `lib/facebook/page-automation.ts`

**Functions:**

```typescript
/**
 * Connect to browser via Chrome DevTools Protocol
 */
export async function connectToBrowser(): Promise<Browser> {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  return browser;
}

/**
 * Create a Facebook page via Playwright automation
 */
export async function createPageInBusinessManager(
  page: Page,
  config: {
    name: string;
    category: string;
    bio: string;
  }
): Promise<string | null> {
  // Implementation from scripts/create-facebook-page.ts
  // Returns page_id or null on failure
}

/**
 * Extract user access token from browser session
 */
export async function extractUserAccessToken(
  page: Page
): Promise<string | null> {
  // Navigate to Graph API Explorer
  // Extract token from page
  // Return token or null
}

/**
 * Get page access token from user access token
 */
export async function getPageAccessToken(
  pageId: string,
  userAccessToken: string
): Promise<string | null> {
  const url = `https://graph.facebook.com/v23.0/${pageId}?fields=access_token&access_token=${userAccessToken}`;
  const response = await fetch(url);
  const data = await response.json();
  return data.access_token || null;
}

/**
 * Select category in page creation form
 */
async function selectCategory(page: Page, category: string): Promise<boolean> {
  // Implementation with fallback logic
}
```

---

### 3.2 Database Helpers

**File:** `lib/facebook/database.ts`

**Functions:**

```typescript
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

/**
 * Sync pages from Facebook to database
 */
export async function syncPagesFromFacebook(
  businessId: string,
  userAccessToken: string
) {
  // 1. Fetch pages from Graph API
  const pages = await fetchPagesFromFacebook(businessId, userAccessToken);

  // 2. For each page, upsert to database
  const summary = {
    added: 0,
    updated: 0,
    disabled: 0,
    total: pages.length,
  };

  for (const fbPage of pages) {
    const existing = await getPageByPageId(fbPage.id);

    if (existing) {
      await updatePage(fbPage.id, {
        page_name: fbPage.name,
        category: fbPage.category,
        access_token: fbPage.access_token,
      });
      summary.updated++;
    } else {
      await createPageInDatabase({
        page_id: fbPage.id,
        page_name: fbPage.name,
        category: fbPage.category,
        access_token: fbPage.access_token,
        status: 'active',
      });
      summary.added++;
    }
  }

  // 3. Disable pages not in Facebook response
  const dbPages = await getAllPages();
  const fbPageIds = pages.map(p => p.id);

  for (const dbPage of dbPages) {
    if (!fbPageIds.includes(dbPage.page_id) && dbPage.status === 'active') {
      await disablePage(dbPage.page_id);
      summary.disabled++;
    }
  }

  return summary;
}

/**
 * Fetch pages from Facebook Graph API
 */
async function fetchPagesFromFacebook(businessId: string, accessToken: string) {
  const url = `https://graph.facebook.com/v23.0/${businessId}/owned_pages?fields=id,name,category,access_token&access_token=${accessToken}`;
  const response = await fetch(url);
  const data = await response.json();
  return data.data || [];
}

/**
 * Get page by page_id
 */
export async function getPageByPageId(pageId: string) {
  const { data } = await supabase
    .from('facebook_pages')
    .select('*')
    .eq('page_id', pageId)
    .single();
  return data;
}

/**
 * Create page in database
 */
export async function createPageInDatabase(pageData: {
  page_id: string;
  page_name: string;
  category: string;
  access_token: string;
  status?: string;
}) {
  const { data, error } = await supabase
    .from('facebook_pages')
    .insert({
      ...pageData,
      status: pageData.status || 'active',
      posts_count: 0,
      posts_today: 0,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Update page in database
 */
export async function updatePage(
  pageId: string,
  updates: Partial<{
    page_name: string;
    category: string;
    access_token: string;
  }>
) {
  const { data, error } = await supabase
    .from('facebook_pages')
    .update(updates)
    .eq('page_id', pageId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Disable page (soft delete)
 */
export async function disablePage(pageId: string) {
  return updatePage(pageId, { status: 'disabled' });
}

/**
 * Get all active pages
 */
export async function getActivePages() {
  const { data } = await supabase
    .from('facebook_pages')
    .select('*')
    .eq('status', 'active')
    .order('created_at', { ascending: false });
  return data || [];
}

/**
 * Get all pages (any status)
 */
export async function getAllPages() {
  const { data } = await supabase
    .from('facebook_pages')
    .select('*')
    .order('created_at', { ascending: false });
  return data || [];
}
```

---

### 3.3 Environment Variables

**Add to `.env.local`:**

```bash
# Facebook
FACEBOOK_BUSINESS_ID=your_business_id
FACEBOOK_APP_ID=your_app_id
FACEBOOK_APP_SECRET=your-app-secret-here

# Supabase (already exists)
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

---

## Phase 4: Initial Sync (Fix Current State)

### Immediate Action: Sync Existing Page

**Option A: Run via Script**

```bash
tsx scripts/sync-existing-page.ts
```

**Option B: Run via API Route (after implementing)**

```bash
curl -X POST http://localhost:3000/api/facebook/sync-pages
```

**What it does:**

1. Fetches all pages from Facebook Business Manager
2. Finds page by name in database
3. Gets access token for that page
4. Inserts into `facebook_pages` table

---

## Implementation Order

### ✅ Sprint 1: Core Page Customization Services - COMPLETE

1. ✅ Created `PageIdeaGenerator.ts` for unique page names
2. ✅ Created `PageMetadataService.ts` for AI metadata generation
3. ✅ Extended `ReplicateImageGenerator.ts` with image generation methods
4. ✅ Created `WelcomePostService.ts` for initial content
5. ✅ Created `PageCustomizationService.ts` for Graph API operations

### ✅ Sprint 2: Orchestration & Integration - COMPLETE

1. ✅ Created `PageCreationOrchestrator.ts` with:
   - `createAndCustomizePage()` method
   - `customizeExistingPage()` method
   - Shared private methods for DRY code
2. ✅ Registered all services in DI container
3. ✅ Tested with 4 existing pages

### ✅ Sprint 3: Dashboard UI & API Routes - COMPLETE

1. ✅ Created `/api/facebook/pages/create` route
2. ✅ Created `/api/facebook/pages/customize` route
3. ✅ Created `/dashboard/facebook-pages` page
4. ✅ Created `FacebookPagesClient.tsx` with interactive buttons
5. ✅ One-click page creation working locally

### ⏳ Sprint 4: Remaining Pages & Scale

1. ⏳ Create remaining 16 pages from YAML
2. ⏳ Production deployment considerations (Playwright in serverless)
3. ⏳ Add sync infrastructure (if needed for multi-environment)
4. ⏳ Add bulk operations (if needed)

---

## Technical Considerations

### Playwright in Production

**Development (Option A):**

- Connect to browser with remote debugging: `--remote-debugging-port=9222`
- Pros: Fast, uses existing session
- Cons: Requires browser running, not scalable

**Production (Option B):**

- Launch headless Chromium in Docker container
- Pros: Self-contained, scalable
- Cons: Slower, more complex setup

**Production (Option C):**

- Use Playwright in serverless (AWS Lambda with layers)
- Pros: Scales to zero, pay per use
- Cons: Cold start time, 15-minute limit

**Recommendation:**

- Start with Option A for development
- Move to Option B for production (Docker)
- Consider Option C for scale (future)

---

### Rate Limiting

**Facebook Graph API Limits:**

- **User tokens:** 200 calls per hour
- **Page tokens:** 4800 \* engaged_users per 24 hours
- **Business tokens:** Higher limits, based on app verification

**Mitigation:**

- Cache sync results (5-minute TTL)
- Batch operations where possible
- Track API calls in database
- Implement exponential backoff

---

### Error Handling

**Playwright Errors:**

- **Timeout:** Retry once with longer timeout, then fail
- **Selector not found:** Take screenshot, log, fail gracefully
- **Browser crashed:** Restart browser, retry operation

**Graph API Errors:**

- **Rate limit:** Return 429, show retry timer
- **Invalid token:** Prompt user to re-authenticate
- **Permission denied:** Show clear error message

**Database Errors:**

- **Unique constraint:** Return user-friendly error
- **Connection timeout:** Retry with exponential backoff
- **Query error:** Log full error, show generic message

---

### Security

**Access Token Handling:**

- ❌ Never expose access tokens in API responses to frontend
- ✅ Strip tokens before sending to client: `delete page.access_token`
- ✅ Use service role key for Supabase operations
- ✅ Validate all inputs before Playwright automation

**CORS & Authentication:**

- Ensure API routes are protected by authentication middleware
- Validate user has permission to manage Facebook pages
- Rate limit API endpoints (100 requests/minute per user)

**Validation:**

```typescript
// Input validation schema
const CreatePageSchema = z.object({
  name: z.string().min(1).max(255),
  category: z.enum([
    'Community Organization',
    'News & Media Website',
    'Nonprofit Organization',
    'Educational Organization',
  ]),
  bio: z.string().max(255).optional(),
});
```

---

## Files to Create

### API Routes

- `app/api/facebook/sync-pages/route.ts`
- `app/api/facebook/create-page/route.ts`
- `app/api/facebook/pages/route.ts`

### Dashboard Pages

- `app/dashboard/facebook/pages/page.tsx`

### Components

- `app/dashboard/facebook/pages/_components/CreatePageModal.tsx`
- `app/dashboard/facebook/pages/_components/PageListTable.tsx`
- `app/dashboard/facebook/pages/_components/StatsCards.tsx`

### Library Functions

- `lib/facebook/page-automation.ts`
- `lib/facebook/database.ts`
- `lib/facebook/types.ts`

### One-time Scripts

- `scripts/sync-existing-page.ts` (to sync the already-created page)

---

## Testing Plan

### Unit Tests

- Database helpers (CRUD operations)
- Input validation
- Error handling

### Integration Tests

- API routes (mock Playwright, real database)
- Sync logic (mock Graph API)
- Page creation flow (end-to-end with test data)

### Manual Testing Checklist

- [ ] Sync existing page from Facebook
- [ ] View pages in dashboard
- [ ] Create new page via UI
- [ ] Verify page appears in Facebook Business Manager
- [ ] Verify page appears in database
- [ ] Test error handling (invalid category, duplicate name)
- [ ] Test sync after manual page deletion on Facebook
- [ ] Test page disabling
- [ ] Test pagination with 50+ pages

---

## Success Criteria

### ✅ Phase 1 Complete: Page Customization Services

- ✅ AI generates unique page names avoiding duplicates
- ✅ AI generates metadata (bio, about, description)
- ✅ AI generates images (profile, cover, featured)
- ✅ AI generates welcome post + initial content
- ✅ Graph API operations working (upload, metadata update, posts)

### ✅ Phase 2 Complete: Orchestration & Integration

- ✅ `PageCreationOrchestrator` handles full workflow
- ✅ Can customize existing pages via script
- ✅ Can create and customize new pages end-to-end
- ✅ Code follows DRY principles (no duplication)
- ✅ All 4 existing pages successfully customized

### ✅ Phase 3 Complete: Dashboard UI

- ✅ Dashboard at `/dashboard/facebook-pages` working
- ✅ Stats cards show page counts
- ✅ One-click page creation button (AI-powered)
- ✅ Re-customize button for existing pages
- ✅ Progress states and error handling

### ⏳ Phase 4 Pending: Scale & Production

- ⏳ Create remaining 16 pages from YAML
- ⏳ Production deployment strategy (Playwright in Docker/Lambda)
- ⏳ Optional: Sync infrastructure for multi-environment
- ⏳ Optional: Bulk operations

---

## Future Enhancements

### V2 Features

- Edit page settings (name, category)
- Delete pages via API (not just database)
- Page insights and analytics
- Bulk operations (create multiple pages)
- Export pages to CSV
- Import pages from CSV

### V3 Features

- Scheduled posting per page
- Page rotation strategy visualization
- A/B testing different page names
- Auto-disable pages with low engagement
- Integration with content generation

---

## Notes & Decisions

### Why Facebook as Source of Truth?

- Facebook Business Manager is the authoritative source
- Pages can be created/deleted outside our app
- Sync ensures database stays consistent
- Prevents orphaned records in database

### Why Not Create Pages via Graph API?

- Facebook Graph API does NOT support creating pages programmatically
- Only option is UI automation via Playwright
- Documented limitation in Facebook API

### Why Sync Instead of Webhooks?

- Facebook doesn't provide webhooks for page creation/deletion
- Polling/sync is the only reliable option
- Caching prevents excessive API calls

### Why Store Access Tokens in Database?

- Need tokens for posting to pages
- Each page has its own token
- Rotating pages requires quick token access
- Tokens can be refreshed programmatically

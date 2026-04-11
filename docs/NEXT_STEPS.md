# Next Steps - Letdown Development Roadmap

Last Updated: 2025-10-04

## 🎯 Where We Are Now

### ✅ What's Working

- Next.js 15 app with TypeScript
- Supabase database with full schema
- Dynamic landing pages at `/[slug]`
- Admin dashboard with review queue
- AI content generation (Sonnet 4.5 with web search)
- Replicate image generation
- Approve/reject workflow
- **Facebook posting service** (code complete, needs credentials)
- **Trending topic automation** (NewsAPI + Reddit RSS)
- AI bias detection with parallel processing
- Manual topic entry form
- Trending topics dashboard

### 🐛 What Needs Fixing

- [ ] **Reddit RSS upvote extraction** - Returns 0 topics (parsing issue)
- [ ] **NewsAPI key needed** - Get free key from newsapi.org and add to .env.local

## 📋 Immediate Next Steps (In Priority Order)

### 1. ✅ ~~Complete Content Generation Testing~~ (DONE)

- ✅ AI generation works end-to-end
- ✅ Content appears in dashboard
- ✅ Approve/reject flow working
- ✅ Status transitions working

---

### 2. ✅ ~~Facebook Posting Service~~ (CODE COMPLETE)

**Status**: All code implemented, needs manual Facebook setup

#### ✅ Completed:

- ✅ `FacebookPoster` service with account rotation
- ✅ Facebook Graph API v21.0 integration
- ✅ `/api/social/post` endpoint
- ✅ "Post to Facebook" button in review UI
- ✅ UTM parameter tracking
- ✅ Database schema for facebook_pages

#### ⏸️ Blocked - Manual Setup Required (See SETUP.md Section 1):

1. [ ] Create Facebook Business Account and verify (1-3 days)
2. [ ] Create Facebook App via Business Manager
3. [ ] Create Facebook Page(s) owned by Business Account
4. [ ] Get page access tokens (short-lived → long-lived)
5. [ ] Add page IDs and tokens to facebook_pages table
6. [ ] (Later) App review for `pages_manage_posts` permission for public posting

---

### 3. ✅ ~~Post Workflow Integration~~ (DONE)

- ✅ "Post Now" button in dashboard
- ✅ Status updates: approved → published when posted
- ✅ Post URL stored in database
- ✅ Error handling in place

---

### 4. Authentication (CURRENT PRIORITY #1)

**Goal**: Protect dashboard with Supabase Auth

- [ ] Set up Supabase Auth with Google OAuth
- [ ] Add login page
- [ ] Protect `/dashboard` and `/test-generate` routes
- [ ] Show user email in dashboard
- [ ] Add logout functionality

**Files to Create/Modify**:

```
src/app/login/page.tsx
src/middleware.ts (route protection)
src/lib/auth.ts (auth helpers)
```

**Why First**: Dashboard is currently open to anyone - need to secure before deploying

---

### 5. ✅ ~~Trending Topic Automation~~ (CODE COMPLETE)

**Status**: Working with NewsAPI, Reddit RSS needs debugging

#### ✅ Completed:

- ✅ `RedditRSSFetcher` - Fetches from configurable subreddits (RSS)
- ✅ `NewsAPIFetcher` - Top headlines with categories/countries
- ✅ `TopicScoringService` - AI bias detection + filtering
- ✅ `/api/trending/fetch` endpoint
- ✅ `/api/trending/add` endpoint (manual entry)
- ✅ Dashboard UI at `/dashboard/trending`
- ✅ Manual topic entry form
- ✅ URL parameters in test-generate page
- ✅ Parallel batch processing (10 at a time)

#### 🐛 Known Issues:

- [ ] Reddit RSS returns 0 topics (upvote extraction bug)
- [ ] Need NewsAPI key (free from newsapi.org)

---

### 6. Netlify Scheduled Functions (CURRENT PRIORITY #2)

**Goal**: Full automation - generate content every 6 hours

- [ ] Create Netlify scheduled function
- [ ] Calls `/api/cron/generate-and-post`
- [ ] Fetches trending topics
- [ ] Generates content for top 5 topics
- [ ] All goes to review queue (human still approves)

**Files to Create**:

```
netlify/functions/scheduled-generate.mts
netlify.toml (config)
src/app/api/cron/generate-and-post/route.ts
```

**Why Sixth**: Only automate once we trust the manual process

---

### 7. Analytics & Tracking

**Goal**: Measure impact and optimize

- [ ] Click tracking on landing pages
- [ ] UTM parameter tracking
- [ ] Time on page / scroll depth
- [ ] Dashboard metrics visualization
- [ ] A/B testing framework (which headlines work best)

---

### 8. Stripe Donations

**Goal**: Accept donations to fund the project

- [ ] Stripe integration
- [ ] Donation buttons on landing pages
- [ ] Transparency page showing fund usage
- [ ] Track which content drives donations

---

### 9. Production Deployment

**Goal**: Launch to real users

- [ ] Deploy to Netlify
- [ ] Set up production environment variables
- [ ] Configure Stripe webhooks
- [ ] Set up error monitoring (Sentry)
- [ ] DNS configuration
- [ ] SSL certificates

---

## 🚀 Recommended Work Order

### Phase A: Core Functionality ✅ COMPLETE

1. ✅ Fix Replicate image generation
2. ✅ Test complete workflow
3. ✅ Build Facebook posting
4. ✅ Integrate posting with approval flow
5. ✅ Build trending topic fetchers

### Phase B: Security & Automation (CURRENT)

6. 🔨 Add authentication (NEXT)
7. ⏸️ Set up Facebook assets (manual work, can be parallel)
8. 🔨 Netlify scheduled functions
9. 🧪 Test automation end-to-end

### Phase C: Analytics & Revenue

10. 📈 Analytics tracking
11. 💰 Stripe donations
12. 📄 Transparency page

### Phase D: Production

13. 🚀 Production deployment
14. 🧪 Load testing
15. 📊 Monitoring & alerting
16. 🎉 Launch!

---

## 🤔 Open Questions to Resolve

1. **Replicate Image Format**: What's the actual response format? Need to debug.
2. **Facebook Pages**: How many should we start with? 3-5 for testing?
3. **Posting Frequency**: Start manual or automate immediately?
4. **Content Approval**: Should some topics be auto-approved based on quality score?
5. **Trending Sources**: Which trending API gives best topics for our mission?

---

## 🎬 What to Work on RIGHT NOW

### Option A: Authentication (Recommended - High Impact)

**Goal**: Secure the dashboard before sharing/deploying

1. Set up Supabase Auth with Google OAuth
2. Create login page
3. Add middleware to protect `/dashboard/*` routes
4. Test auth flow

**Why**: Dashboard is currently open to anyone with the URL

---

### Option B: Facebook Asset Setup (Manual Work)

**Goal**: Get real credentials to test posting

1. Create Facebook Business Account at business.facebook.com
2. Submit business verification (1-3 days wait)
3. Create Facebook App via Business Manager
4. Create Facebook Page(s) owned by Business Account
5. Generate page access tokens (short-lived → long-lived)
6. Insert page IDs and tokens into `facebook_pages` table
7. Test posting to real Facebook (Development Mode first)

**Why**: Code is ready but untested with real credentials
**Timeline**: 1-3 days for business verification
**See**: SETUP.md Section 1 for detailed steps

---

### Option C: Netlify Scheduled Functions (Automation)

**Goal**: Auto-generate content every 6 hours

1. Create Netlify scheduled function
2. Build `/api/cron/generate-and-post` endpoint
3. Fetch trending topics → generate content → review queue
4. Test locally with Netlify CLI

**Why**: Achieve full automation of content pipeline

---

## 📝 Notes

- Keep PROGRESS.md updated as we complete tasks
- Update ETHICS.md if we make decisions about automation
- Document any API keys/secrets in SETUP.md
- Test everything locally before deploying

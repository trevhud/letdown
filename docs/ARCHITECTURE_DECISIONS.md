# Architecture Decisions

This document captures key architectural decisions and their rationale.

## 1. Token Management

### Decision: Automated Token Refresh with Expiry Monitoring

**Problem:** Facebook page access tokens expire after 60 days max.

**Solution:**

- Store token metadata in database (token, expires_at, page_id)
- Background job checks expiry daily
- Alert dashboard when <7 days remaining
- Auto-refresh tokens using Facebook's token exchange endpoint
- Fallback: Manual refresh instructions if auto-refresh fails

**Database Schema Addition:**

```sql
CREATE TABLE facebook_tokens (
  id UUID PRIMARY KEY,
  page_id TEXT NOT NULL,
  page_name TEXT NOT NULL,
  access_token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  last_refreshed_at TIMESTAMPTZ DEFAULT NOW(),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'expiring', 'expired'))
);
```

## 2. Trending Topics Strategy

### Decision: Multi-Source, Partisan-Aware Trending Detection

**Problem:** Left and right trends may differ; Facebook has no public trending API.

**Solution:**

- **Multiple Sources:**
  - X Trending API (if read access is free/cheap)
  - Google Trends API
  - NewsAPI or similar aggregators
  - Reddit trending (via API)

- **Partisan Detection:**
  - Track trends separately by sentiment
  - Tag topics as "left-leaning", "right-leaning", or "neutral"
  - Generate content matching the trend's natural sentiment

- **Architecture:**

  ```typescript
  interface ITrendingService {
    fetchTrending(): Promise<TrendingTopic[]>;
    getPlatform(): string;
    getSentimentBias(): 'left' | 'right' | 'neutral';
  }

  // Multiple implementations:
  class XTrendingService implements ITrendingService { ... }
  class GoogleTrendsService implements ITrendingService { ... }
  class RedditTrendingService implements ITrendingService { ... }
  ```

**Database Schema Addition:**

```sql
ALTER TABLE trending_topics
  ADD COLUMN source TEXT NOT NULL,
  ADD COLUMN sentiment_bias TEXT CHECK (sentiment_bias IN ('left', 'right', 'neutral'));
```

## 3. Content Moderation

### Decision: Automated with Dry-Run Mode (No Human in Loop)

**Problem:** Need speed but also safety.

**Solution:**

- **Dry-Run Mode:** Toggle in config to preview without posting

  ```typescript
  CONFIG.DRY_RUN = {
    enabled: true, // Set to false for production
    outputPath: '/tmp/dry-run-posts.json',
    displayInDashboard: true,
  };
  ```

- **Preview Dashboard:**
  - Shows what would be posted
  - Side-by-side with what actually posted (when live)
  - Approve/reject functionality (optional, for manual testing)

- **Safety Checks (Automated):**
  - Profanity filter (light touch - clickbait often uses strong language)
  - Check against known harmful patterns
  - Log all generated content for review

**Implementation:**

```typescript
// In FacebookPoster.post()
if (CONFIG.DRY_RUN.enabled) {
  console.log('[DRY-RUN] Would post:', content);
  await saveDryRunPost(content);
  return { success: true, postUrl: 'DRY-RUN-MODE' };
}
```

## 4. Image Storage

### Decision: Download and Store in Supabase Storage

**Problem:** Replicate image URLs are temporary.

**Solution:**

- Download image immediately after generation
- Upload to Supabase Storage (already in stack)
- Store permanent URL in database
- Set up CDN via Supabase (built-in)

**Flow:**

```typescript
// After Replicate generates image
const imageUrl = await replicate.run(...);
const imageBuffer = await fetch(imageUrl).then(r => r.arrayBuffer());

// Upload to Supabase Storage
const { data } = await supabase.storage
  .from('generated-images')
  .upload(`${contentId}.png`, imageBuffer);

const publicUrl = supabase.storage
  .from('generated-images')
  .getPublicUrl(data.path);

// Store public URL in database
```

**Backup Strategy:**

- Enable Supabase automatic backups
- Keep Replicate URLs in DB for 7 days (fallback)
- Monitor storage usage and costs

## 5. Testing Strategy

### Decision: Dry-Run Mode for Development, Test Pages for Staging

**Environments:**

1. **Development:** Dry-run mode only (no actual posting)
2. **Staging:** Real Facebook test pages (not public)
3. **Production:** Real pages with real audience

**Facebook Test Setup:**

- Create separate test pages
- Use Facebook Test Users
- Enable "Development Mode" in app settings
- Posts visible only to test users

## 6. Click Attribution

### Decision: Comprehensive Metadata Tracking

**Problem:** Need to know what works (platform, account, model, prompt).

**Solution:** Track everything in URL and database.

**URL Structure:**

```
/reveal/[postId]?utm_source=facebook&utm_account=concerned-citizens&utm_model=claude-3.7&utm_variant=provocative
```

**Database Schema:**

```sql
ALTER TABLE posts
  ADD COLUMN ai_model TEXT,
  ADD COLUMN ai_prompt TEXT,
  ADD COLUMN ai_temperature FLOAT,
  ADD COLUMN prompt_variant TEXT;

ALTER TABLE clicks
  ADD COLUMN utm_source TEXT,
  ADD COLUMN utm_account TEXT,
  ADD COLUMN utm_model TEXT,
  ADD COLUMN utm_variant TEXT;
```

**What We Track:**

- Platform (Facebook, X, Instagram)
- Account name (which page posted)
- AI model used (Claude, GPT-4, etc.)
- Prompt variant (A/B testing)
- Temperature and other AI params
- User agent, referrer, session
- Time to click, time on page
- Scroll depth, shares, donations

## 7. Account Rotation

### Decision: Database-Backed Rotation State

**Problem:** In-memory state resets on server restart.

**Solution:**

```sql
CREATE TABLE account_rotation_state (
  platform TEXT PRIMARY KEY,
  current_index INTEGER DEFAULT 0,
  last_used_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE social_accounts (
  id UUID PRIMARY KEY,
  platform TEXT NOT NULL,
  account_name TEXT NOT NULL,
  page_id TEXT,
  access_token TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'banned', 'rate_limited')),
  posts_today INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

**Rotation Logic:**

1. Query active accounts for platform
2. Get current index from rotation_state
3. Select account at index
4. Increment index (wrap around)
5. Update rotation_state
6. Check if account is rate-limited or banned
7. Skip to next if needed

**Benefits:**

- Persists across restarts
- Supports dynamic account addition/removal
- Tracks account health
- Prevents posting to banned accounts

## 8. Automation Strategy

### Decision: Netlify Scheduled Functions (Not Supabase Cron)

**Problem:** Supabase cron → webhook requires IP allowlist and secret management. Vercel has political concerns (CEO's views).

**Solution:** Use Netlify's scheduled functions.

**Implementation:**

1. Create `netlify/functions/scheduled-generate.mts`:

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

  const data = await response.json();
  console.log('Cron job result:', data);

  return { statusCode: 200 };
});
```

2. Add to `netlify.toml`:

```toml
[functions]
  directory = "netlify/functions"
```

**Benefits:**

- Native to deployment platform
- No political baggage (unlike Vercel)
- Built-in cron syntax
- Easy debugging via Functions tab
- No IP allowlisting needed
- Integrated with Netlify logs

**Drawbacks:**

- Requires scheduled function setup (one-time)
- Free tier: limited scheduled functions
- Must still secure API endpoint

**Security:**

```typescript
// In /api/cron/generate-and-post/route.ts
export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // ... rest of logic
}
```

## 9. Facebook Page Management

### Decision: Database-Backed, Manual Creation (For Now)

**Problem:** Need to scale to hundreds of pages.

**Reality Check:** Facebook **does not allow** automated page creation. This violates TOS and will get you banned.

**Solution:**

- Create pages manually (or via scripts using personal account)
- Store page metadata in database
- System pulls from DB for posting

**Database Schema:**

```sql
CREATE TABLE facebook_pages (
  id UUID PRIMARY KEY,
  page_id TEXT UNIQUE NOT NULL,
  page_name TEXT NOT NULL,
  access_token TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ,
  category TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  status TEXT DEFAULT 'active',
  posts_count INTEGER DEFAULT 0,
  last_post_at TIMESTAMPTZ
);
```

**Admin Dashboard Features:**

- Add new page (paste token)
- View all pages
- Check token expiry
- Disable/enable pages
- View per-page analytics

**Scaling Strategy:**

1. Start with 3-5 pages (Phase 1)
2. Create 10-20 more manually (Phase 2)
3. Hire VAs to create pages (Phase 3)
4. Consider purchasing aged pages (risky but faster)

**Important:** Each page needs separate token. No way around this.

## 10. AI Model Flexibility

### Decision: Multi-Model Support with A/B Testing

**Problem:** Want to test different models and prompts.

**Solution:**

```typescript
CONFIG.AI = {
  models: [
    { provider: 'anthropic', model: 'claude-3-7-sonnet', weight: 0.5 },
    { provider: 'openai', model: 'gpt-4-turbo', weight: 0.3 },
    { provider: 'google', model: 'gemini-2.0-flash', weight: 0.2 },
  ],
  prompts: {
    provocative: { template: '...', weight: 0.6 },
    factual: { template: '...', weight: 0.4 },
  },
};
```

**Model Selection:**

```typescript
function selectModel() {
  const rand = Math.random();
  let cumulative = 0;
  for (const model of CONFIG.AI.models) {
    cumulative += model.weight;
    if (rand < cumulative) return model;
  }
}
```

**Benefits:**

- A/B test different models
- Optimize for cost vs quality
- Track which models drive clicks
- Easy to adjust weights based on performance

## 11. Rate Limiting & Safeguards

### Decision: Platform-Level Rate Limiting, Cost Tracking in Providers

**Rate Limits:**

- Facebook: ~200 posts/hour per page (unofficial limit)
- Track posts per account in DB
- Enforce limits in code before posting
- Rotate to next account when limit hit

```typescript
async canPost(accountId: string): Promise<boolean> {
  const account = await db.getAccount(accountId);
  const postsInLastHour = await db.getPostCount(accountId, '1 hour');

  if (postsInLastHour >= 200) {
    await db.updateAccountStatus(accountId, 'rate_limited');
    return false;
  }
  return true;
}
```

**Cost Tracking:**

- Use dedicated API keys per provider
- Monitor costs in provider dashboards
- Log costs per post in database
- Alert if daily costs exceed threshold (via webhook)

## 12. Failure Handling

### Decision: Graceful Degradation with Retry Logic

**Account Banned Mid-Cycle:**

```typescript
async post(content: PostContent): Promise<PostResult> {
  try {
    const result = await facebookAPI.post(...);
    return { success: true, postUrl: result.url };
  } catch (error) {
    if (error.code === 'ACCOUNT_BANNED') {
      await db.updateAccountStatus(account.id, 'banned');
      // Workflow automatically tries next account
      return { success: false, error: 'Account banned' };
    }
    // ... other error handling
  }
}
```

**Platform Outage:**

- Detect via error codes
- Skip platform for current cycle
- Retry next cycle
- Alert dashboard

**AI Service Outage:**

- Try alternative model
- Queue for retry
- Alert if all models fail

## Open Questions & Future Considerations

### 1. Facebook Page Automation

**Question:** You mentioned automating Facebook page/group creation.

**Reality:** Facebook strictly prohibits this. Violates TOS. Detection = instant ban.

**Alternatives:**

- Manual creation (slow but safe)
- VA outsourcing (faster, still manual)
- Purchase aged pages (risky, expensive)

**My recommendation:** Start manual, validate concept, then decide if risk is worth it.

### 2. Legal & Compliance

**Missing:**

- Privacy policy (required for Facebook app review)
- Terms of service
- GDPR compliance (if EU users)
- CCPA compliance (if CA users)

**Action:** You said you'll add these later. Make sure to do so before Facebook app review.

### 3. Content Safety Edge Cases

**Scenario:** AI generates something actually harmful (rare but possible).

**Current safeguards:**

- Dry-run mode for testing
- All content logged for review

**Additional safeguards:**

- Automated profanity/slur detection
- Hate speech detection (via Perspective API?)
- Manual review of flagged content
- Kill switch to stop all posting

**Question:** What's your risk tolerance here?

### 4. Image Generation Alternatives

**Current:** Replicate (~$0.08/image)

**Alternatives:**

- DALL-E 3: $0.04/image (cheaper, potentially lower quality)
- Stable Diffusion (self-hosted): Nearly free but requires GPU
- Midjourney: No official API yet

**Should we support multiple image providers like we do for text?**

### 5. Monitoring & Alerts

**What to monitor:**

- Token expiry (7 days warning)
- Account bans
- Rate limits hit
- Cost spikes
- Error rates
- Posting success rate

**How to alert:**

- Email
- Slack webhook
- SMS (critical only)
- Dashboard notifications

**Need to set up alerting infrastructure.**

---

## Summary of Key Architectural Decisions

✅ **Token Management:** Auto-refresh with monitoring
✅ **Trending:** Multi-source, partisan-aware
✅ **Moderation:** Automated with dry-run mode
✅ **Images:** Download & store in Supabase
✅ **Testing:** Dry-run + test pages
✅ **Attribution:** Comprehensive metadata tracking
✅ **Rotation:** Database-backed state
✅ **Cron:** Netlify Scheduled Functions
✅ **Pages:** Database-backed, manual creation
✅ **AI:** Multi-model with A/B testing
✅ **Costs:** Provider-tracked, in-app monitoring
✅ **Failures:** Graceful degradation, retry logic

⚠️ **Still Need to Address:**

- Legal docs (privacy, ToS)
- Content safety edge cases
- Monitoring/alerting setup
- Multi-provider image generation (optional)

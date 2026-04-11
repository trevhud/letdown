# Web Search Provider Compatibility Matrix

Last updated: 2025-10-09 (Tested with all providers)

This document tracks which fact-checking domains are accessible by each web search provider.

## 🎯 TL;DR - Use Multi-Provider Strategy

**Combined Anthropic + Tavily = 100% coverage (8/8 domains)**

- Use **Anthropic** for: snopes.com, fullfact.org, mediabiasfactcheck.com
- Use **Tavily** for: reuters.com, apnews.com, factcheck.afp.com
- Either works for: factcheck.org, politifact.com

This document tracks which fact-checking domains are accessible by each web search provider.

## Testing

Run the test script to verify compatibility:

```bash
npx tsx scripts/test-web-search-providers.ts
```

## Anthropic Web Search

**Status**: ✓ WORKING (5/8 domains)
**API**: `anthropic.tools.webSearch_20250305()`
**Cost**: $10/1000 searches
**Response Time**: ~12-17 seconds per search

### Accessible Domains (5)

- ✅ factcheck.org
- ✅ snopes.com
- ✅ politifact.com
- ✅ fullfact.org
- ✅ mediabiasfactcheck.com

### Blocked Domains (3)

- ❌ reuters.com - Blocks Anthropic crawler
- ❌ apnews.com - Blocks Anthropic crawler
- ❌ factcheck.afp.com - Blocks Anthropic crawler

### Notes

- Best for: snopes.com, fullfact.org, mediabiasfactcheck.com (exclusive access)
- Integrates directly with Vercel AI SDK
- Highest quality results but slowest response time

## Tavily Search

**Status**: ✓ WORKING (4/8 domains)
**API**: Direct REST API (`https://api.tavily.com/search`)
**Cost**: Free tier available, $5/month for 1000 searches
**Response Time**: ~4 seconds per search

### Accessible Domains (4)

- ✅ factcheck.org
- ✅ reuters.com ⭐ (Anthropic can't access)
- ✅ factcheck.afp.com ⭐ (Anthropic can't access)
- ✅ apnews.com ⭐ (Anthropic can't access)

### Missing Domains (4)

- ❌ snopes.com
- ❌ politifact.com
- ❌ fullfact.org
- ❌ mediabiasfactcheck.com

### Notes

- **Perfect complement to Anthropic** - covers the 3 domains Anthropic can't access
- Fastest response time (4s vs 12-17s for Anthropic)
- Supports `include_domains` parameter for filtering
- Returns structured JSON with URLs, titles, and content

## Exa Search

**Status**: ✓ WORKING (5/8 domains)
**API**: Direct REST API (`https://api.exa.ai/search`)
**Cost**: Free tier available
**Response Time**: ~1.6 seconds per search

### Accessible Domains (5)

- ✅ factcheck.org
- ✅ apnews.com
- ✅ reuters.com
- ✅ politifact.com
- ✅ factcheck.afp.com

### Missing Domains (3)

- ❌ snopes.com
- ❌ fullfact.org
- ❌ mediabiasfactcheck.com

### Notes

- Fastest response time (1.6s)
- Good coverage but misses some key fact-checkers
- Supports `includeDomains` parameter
- Alternative to Tavily for speed

## Perplexity Search

**Status**: ✗ FAILED
**API**: `https://api.perplexity.ai/chat/completions`
**Cost**: Varies by model

### Notes

- Did not return citations in testing
- May work with different configuration
- Not recommended for this use case

## Recommendations

### 🏆 Best Strategy: Multi-Provider (100% Coverage)

**Use Anthropic + Tavily for complete coverage:**

```typescript
// For domains Anthropic can access
const anthropicDomains = [
  'factcheck.org',
  'snopes.com',
  'politifact.com',
  'fullfact.org',
  'mediabiasfactcheck.com',
];

// For domains Anthropic CANNOT access
const tavilyDomains = ['reuters.com', 'apnews.com', 'factcheck.afp.com'];
```

**Implementation:**

1. Try Anthropic first (better quality, integrated with Vercel AI SDK)
2. Fall back to Tavily for reuters.com, apnews.com, factcheck.afp.com
3. This gives 100% coverage with optimal quality

### Alternative: Single Provider Options

**Anthropic only (5/8 domains):**

- Best quality
- Misses major news fact-checkers (Reuters, AP, AFP)
- Integrated with AI generation

**Exa only (5/8 domains):**

- Fastest (1.6s)
- Misses Snopes, FullFact, Media Bias Fact Check
- Good for speed-critical applications

**Tavily only (4/8 domains):**

- Good speed (4s)
- Covers news fact-checkers
- Misses Snopes, PolitiFact, FullFact, MBFC

## Crawler User Agents

- **Anthropic**: `anthropic-ai` - [More info](https://support.anthropic.com/en/articles/8896518)
- **Google**: Uses standard Googlebot
- **OpenAI**: Uses standard crawlers

## Alternative Solutions

If web search providers don't work:

1. **Direct API access**: Many fact-checkers have APIs (e.g., ClaimReview API)
2. **RSS feeds**: Most fact-checkers publish RSS feeds
3. **Custom scraping**: Use Puppeteer/Playwright with residential proxies
4. **Third-party aggregators**: Services that aggregate fact-checks

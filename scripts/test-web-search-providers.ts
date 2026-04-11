/**
 * Test script to verify which web search providers can access fact-checking sites
 *
 * Run with: npx tsx scripts/test-web-search-providers.ts
 */

import dotenv from 'dotenv';
import path from 'path';

// Load .env.local explicitly
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

import { anthropic } from '@ai-sdk/anthropic';
import { google } from '@ai-sdk/google';
import { openai } from '@ai-sdk/openai';
import { generateText } from 'ai';

// Fact-checking domains we want to test
const FACT_CHECK_DOMAINS = [
  'factcheck.org',
  'snopes.com',
  'politifact.com',
  'reuters.com',
  'apnews.com',
  'factcheck.afp.com',
  'fullfact.org',
  'mediabiasfactcheck.com',
];

const TEST_QUERY = 'climate change fact check';

interface TestResult {
  provider: string;
  success: boolean;
  accessibleDomains: string[];
  blockedDomains: string[];
  error?: string;
  sources?: Array<{ url: string; title?: string }>;
  responseTime?: number;
}

async function testAnthropicWebSearch(): Promise<TestResult> {
  const result: TestResult = {
    provider: 'Anthropic',
    success: false,
    accessibleDomains: [],
    blockedDomains: [],
  };

  for (const domain of FACT_CHECK_DOMAINS) {
    console.log(`  Testing: ${domain}...`);

    try {
      const startTime = Date.now();
      const response = await generateText({
        model: anthropic('claude-sonnet-4-5'),
        prompt: `Search for: ${TEST_QUERY}`,
        tools: {
          web_search: anthropic.tools.webSearch_20250305({
            maxUses: 1,
            allowedDomains: [domain],
          }),
        },
        maxSteps: 3,
      });
      const endTime = Date.now();

      if (response.toolResults && response.toolResults.length > 0) {
        console.log(`    ✓ ACCESSIBLE (${endTime - startTime}ms)`);
        result.accessibleDomains.push(domain);
        result.success = true;
      } else {
        console.log(`    ✗ NO RESULTS`);
        result.blockedDomains.push(domain);
      }
    } catch (error) {
      const err = error as Error;
      if (err.message?.includes('not accessible to our user agent')) {
        console.log(`    ✗ BLOCKED (crawler not allowed)`);
        result.blockedDomains.push(domain);
      } else {
        console.log(`    ✗ ERROR: ${err.message.substring(0, 100)}`);
        result.blockedDomains.push(domain);
      }
    }
  }

  return result;
}

async function testTavilySearch(): Promise<TestResult> {
  const result: TestResult = {
    provider: 'Tavily',
    success: false,
    accessibleDomains: [],
    blockedDomains: [],
  };

  console.log(`  Testing general search...`);

  try {
    const startTime = Date.now();
    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_key: process.env.TAVILY_API_KEY,
        query: TEST_QUERY,
        search_depth: 'advanced',
        include_domains: FACT_CHECK_DOMAINS,
        max_results: 10,
      }),
    });
    const endTime = Date.now();

    const data = await response.json();

    if (data.results && data.results.length > 0) {
      console.log(
        `    ✓ SUCCESS (${endTime - startTime}ms, ${data.results.length} results)`
      );
      result.success = true;

      // Check which domains returned results
      const foundDomains = new Set<string>();
      for (const resultItem of data.results) {
        const url = new URL(resultItem.url);
        const domain = url.hostname.replace('www.', '');
        foundDomains.add(domain);
      }

      result.accessibleDomains = Array.from(foundDomains);
      result.blockedDomains = FACT_CHECK_DOMAINS.filter(
        d => !foundDomains.has(d)
      );

      console.log(
        `    Found results from: ${result.accessibleDomains.join(', ')}`
      );
    } else {
      console.log(`    ✗ NO RESULTS`);
      result.error = 'No results returned';
    }
  } catch (error) {
    const err = error as Error;
    console.log(`    ✗ ERROR: ${err.message}`);
    result.error = err.message;
  }

  return result;
}

async function testExaSearch(): Promise<TestResult> {
  const result: TestResult = {
    provider: 'Exa',
    success: false,
    accessibleDomains: [],
    blockedDomains: [],
  };

  console.log(`  Testing general search...`);

  try {
    const startTime = Date.now();
    const response = await fetch('https://api.exa.ai/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.EXA_API_KEY!,
      },
      body: JSON.stringify({
        query: TEST_QUERY,
        includeDomains: FACT_CHECK_DOMAINS,
        numResults: 10,
        contents: {
          text: true,
        },
      }),
    });
    const endTime = Date.now();

    const data = await response.json();

    if (data.results && data.results.length > 0) {
      console.log(
        `    ✓ SUCCESS (${endTime - startTime}ms, ${data.results.length} results)`
      );
      result.success = true;

      // Check which domains returned results
      const foundDomains = new Set<string>();
      for (const resultItem of data.results) {
        const url = new URL(resultItem.url);
        const domain = url.hostname.replace('www.', '');
        foundDomains.add(domain);
      }

      result.accessibleDomains = Array.from(foundDomains);
      result.blockedDomains = FACT_CHECK_DOMAINS.filter(
        d => !foundDomains.has(d)
      );

      console.log(
        `    Found results from: ${result.accessibleDomains.join(', ')}`
      );
    } else {
      console.log(
        `    ✗ NO RESULTS: ${JSON.stringify(data).substring(0, 200)}`
      );
      result.error = data.message || 'No results returned';
    }
  } catch (error) {
    const err = error as Error;
    console.log(`    ✗ ERROR: ${err.message}`);
    result.error = err.message;
  }

  return result;
}

async function testPerplexitySearch(): Promise<TestResult> {
  const result: TestResult = {
    provider: 'Perplexity',
    success: false,
    accessibleDomains: [],
    blockedDomains: [],
  };

  console.log(`  Testing search with domain filtering...`);

  try {
    const startTime = Date.now();
    const domainFilter = FACT_CHECK_DOMAINS.map(d => `site:${d}`).join(' OR ');
    const response = await fetch('https://api.perplexity.ai/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.PERPLEXITY_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'llama-3.1-sonar-small-128k-online',
        messages: [
          {
            role: 'system',
            content:
              'You are a helpful assistant. Provide the URLs of the sources you used.',
          },
          {
            role: 'user',
            content: `${TEST_QUERY} ${domainFilter}`,
          },
        ],
        return_citations: true,
        return_images: false,
      }),
    });
    const endTime = Date.now();

    const data = await response.json();

    if (data.citations && data.citations.length > 0) {
      console.log(
        `    ✓ SUCCESS (${endTime - startTime}ms, ${data.citations.length} citations)`
      );
      result.success = true;

      // Check which domains returned results
      const foundDomains = new Set<string>();
      for (const citation of data.citations) {
        try {
          const url = new URL(citation);
          const domain = url.hostname.replace('www.', '');
          foundDomains.add(domain);
        } catch {
          // Skip invalid URLs
        }
      }

      result.accessibleDomains = Array.from(foundDomains);
      result.blockedDomains = FACT_CHECK_DOMAINS.filter(
        d => !foundDomains.has(d)
      );

      console.log(
        `    Found results from: ${result.accessibleDomains.join(', ')}`
      );
    } else {
      console.log(`    ✗ NO CITATIONS`);
      result.error = 'No citations returned';
    }
  } catch (error) {
    const err = error as Error;
    console.log(`    ✗ ERROR: ${err.message}`);
    result.error = err.message;
  }

  return result;
}

async function main() {
  console.log('='.repeat(80));
  console.log('Web Search Provider Test - Fact-Checking Domain Accessibility');
  console.log('='.repeat(80));

  const results: TestResult[] = [];

  // Test Anthropic
  console.log('\n\n🧪 Testing Anthropic Web Search...');
  console.log('-'.repeat(80));
  try {
    const anthropicResult = await testAnthropicWebSearch();
    results.push(anthropicResult);
  } catch (error) {
    const err = error as Error;
    console.error('Anthropic test failed:', err.message);
    results.push({
      provider: 'Anthropic',
      success: false,
      accessibleDomains: [],
      blockedDomains: FACT_CHECK_DOMAINS,
      error: err.message,
    });
  }

  // Test Tavily
  console.log('\n\n🧪 Testing Tavily Search...');
  console.log('-'.repeat(80));
  try {
    const tavilyResult = await testTavilySearch();
    results.push(tavilyResult);
  } catch (error) {
    const err = error as Error;
    console.error('Tavily test failed:', error.message);
    results.push({
      provider: 'Tavily',
      success: false,
      accessibleDomains: [],
      blockedDomains: [],
      error: err.message,
    });
  }

  // Test Exa
  console.log('\n\n🧪 Testing Exa Search...');
  console.log('-'.repeat(80));
  try {
    const exaResult = await testExaSearch();
    results.push(exaResult);
  } catch (error) {
    const err = error as Error;
    console.error('Exa test failed:', error.message);
    results.push({
      provider: 'Exa',
      success: false,
      accessibleDomains: [],
      blockedDomains: [],
      error: err.message,
    });
  }

  // Test Perplexity
  console.log('\n\n🧪 Testing Perplexity Search...');
  console.log('-'.repeat(80));
  try {
    const perplexityResult = await testPerplexitySearch();
    results.push(perplexityResult);
  } catch (error) {
    const err = error as Error;
    console.error('Perplexity test failed:', error.message);
    results.push({
      provider: 'Perplexity',
      success: false,
      accessibleDomains: [],
      blockedDomains: [],
      error: err.message,
    });
  }

  // Print summary
  console.log('\n\n');
  console.log('='.repeat(80));
  console.log('SUMMARY');
  console.log('='.repeat(80));

  for (const result of results) {
    console.log(`\n${result.provider}:`);
    console.log(`  Status: ${result.success ? '✓ WORKING' : '✗ FAILED'}`);

    if (result.accessibleDomains.length > 0) {
      console.log(`  Accessible domains (${result.accessibleDomains.length}):`);
      result.accessibleDomains.forEach(domain =>
        console.log(`    - ${domain}`)
      );
    }

    if (result.blockedDomains.length > 0) {
      console.log(
        `  Blocked/Missing domains (${result.blockedDomains.length}):`
      );
      result.blockedDomains.forEach(domain => console.log(`    - ${domain}`));
    }

    if (result.error) {
      console.log(`  Error: ${result.error}`);
    }
  }

  // Domain coverage analysis
  console.log('\n\n='.repeat(80));
  console.log('DOMAIN COVERAGE ANALYSIS');
  console.log('='.repeat(80));

  const domainCoverage = new Map<string, string[]>();
  for (const domain of FACT_CHECK_DOMAINS) {
    domainCoverage.set(domain, []);
  }

  for (const result of results) {
    if (result.success) {
      for (const domain of result.accessibleDomains) {
        const providers = domainCoverage.get(domain) || [];
        providers.push(result.provider);
        domainCoverage.set(domain, providers);
      }
    }
  }

  console.log('\nDomain → Available Providers:');
  for (const [domain, providers] of domainCoverage.entries()) {
    if (providers.length > 0) {
      console.log(`  ✓ ${domain}: ${providers.join(', ')}`);
    } else {
      console.log(`  ✗ ${domain}: NONE`);
    }
  }

  console.log('\n\n='.repeat(80));
  console.log('RECOMMENDATION');
  console.log('='.repeat(80));

  const workingProviders = results.filter(r => r.success);

  if (workingProviders.length === 0) {
    console.log('\n⚠️  No providers can access fact-checking sites!');
    console.log('   Consider using a custom web scraping solution.');
  } else {
    const bestProvider = workingProviders.reduce((best, current) => {
      const currentScore = current.accessibleDomains.length;
      const bestScore = best.accessibleDomains.length;
      return currentScore > bestScore ? current : best;
    });

    console.log(`\n✓ Best single provider: ${bestProvider.provider}`);
    console.log(
      `  Accessible domains: ${bestProvider.accessibleDomains.length}/${FACT_CHECK_DOMAINS.length}`
    );

    // Check if combining providers gives better coverage
    const allAccessibleDomains = new Set<string>();
    for (const result of workingProviders) {
      result.accessibleDomains.forEach(d => allAccessibleDomains.add(d));
    }

    if (allAccessibleDomains.size > bestProvider.accessibleDomains.length) {
      console.log(`\n💡 Multi-provider strategy:`);
      console.log(
        `  Combined coverage: ${allAccessibleDomains.size}/${FACT_CHECK_DOMAINS.length} domains`
      );
      console.log(`  Use multiple providers based on domain mapping above`);
    }
  }

  console.log('\n');
}

main().catch(console.error);

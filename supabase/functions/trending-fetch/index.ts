import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

// Import shared utilities
import {
  fetchRSSTopics,
  deduplicateTopics,
  scoreContention,
  filterByContention,
  filterByType,
  RSS_FEEDS,
  type TopicWithContention,
} from '../../../src/lib/trending-fetch-shared.ts';

// Configuration from constants
const CONFIG = {
  TRENDING: {
    sources: [
      { name: 'snopes', enabled: true, weight: 0.8, type: 'fact-check' },
      { name: 'politifact', enabled: true, weight: 0.8, type: 'fact-check' },
      { name: 'factcheck-org', enabled: true, weight: 0.8, type: 'fact-check' },
      { name: 'breitbart', enabled: true, weight: 0.6, type: 'partisan-right' },
      {
        name: 'gateway-pundit',
        enabled: true,
        weight: 0.6,
        type: 'partisan-right',
      },
      {
        name: 'daily-wire',
        enabled: true,
        weight: 0.5,
        type: 'partisan-right',
      },
      {
        name: 'infowars',
        enabled: true,
        weight: 0.7,
        type: 'conspiracy-right',
      },
      {
        name: 'zerohedge',
        enabled: true,
        weight: 0.6,
        type: 'conspiracy-libertarian',
      },
    ],
    filtering: {
      minContentionScore: 60,
      contentionTypes: ['clickbait', 'conspiracy', 'partisan'],
    },
  },
};

// Verify API secret
function verifyApiSecret(req: Request): boolean {
  const apiSecret = req.headers.get('x-api-secret');
  const expectedSecret = Deno.env.get('CRON_SECRET');

  if (!expectedSecret) {
    console.warn('[TrendingFetch] CRON_SECRET not configured');
    return false;
  }

  return apiSecret === expectedSecret;
}

serve(async req => {
  try {
    // Verify API secret
    if (!verifyApiSecret(req)) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    console.log('[TrendingFetch] Starting trending topics fetch...');

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch from all enabled sources IN PARALLEL
    const enabledSources = CONFIG.TRENDING.sources.filter(s => s.enabled);
    console.log(
      `[TrendingFetch] Fetching from ${enabledSources.length} sources in parallel:`,
      enabledSources.map(s => s.name).join(', ')
    );

    const fetchPromises = enabledSources.map(async source => {
      const rssUrl = RSS_FEEDS[source.name];
      if (!rssUrl) {
        console.warn(`[TrendingFetch] No RSS URL for source: ${source.name}`);
        return [];
      }

      try {
        const topics = await fetchRSSTopics(rssUrl, source.name, source.type);
        console.log(
          `[TrendingFetch] ✓ ${source.name}: ${topics.length} topics`
        );
        return topics;
      } catch (error) {
        const err = error as Error;
        console.error(`[TrendingFetch] ✗ ${source.name} error:`, err.message);
        return [];
      }
    });

    const results = await Promise.all(fetchPromises);
    const allTopics = results.flat();

    console.log(
      `\n[TrendingFetch] 📊 Total topics fetched: ${allTopics.length}`
    );

    // Score topics for contention/sensationalism
    const anthropicApiKey = Deno.env.get('ANTHROPIC_API_KEY');
    let topicsWithContention: TopicWithContention[];

    if (anthropicApiKey) {
      topicsWithContention = await scoreContention(allTopics, anthropicApiKey);
      console.log(`\n[TrendingFetch] 🔥 Contention analysis complete`);
    } else {
      console.warn(
        '[TrendingFetch] ⚠ ANTHROPIC_API_KEY not set, using default scores'
      );
      topicsWithContention = await scoreContention(allTopics, '');
    }

    // Filter by contention score
    let filteredTopics = filterByContention(
      topicsWithContention,
      CONFIG.TRENDING.filtering.minContentionScore
    );

    // Filter by contention type
    filteredTopics = filterByType(
      filteredTopics,
      CONFIG.TRENDING.filtering.contentionTypes
    );

    console.log(
      `\n[TrendingFetch] 🎯 After filtering: ${filteredTopics.length} topics`
    );

    // Deduplicate similar topics
    const uniqueTopics = deduplicateTopics(filteredTopics);

    console.log(
      `\n[TrendingFetch] ✨ Final count: ${uniqueTopics.length} unique topics`
    );

    // Convert to database format
    const topicsForDB = uniqueTopics.map(t => ({
      topic: t.topic,
      source: t.source,
      source_url: t.source_url,
      engagement_score: t.engagement_score,
      fetched_at: t.fetched_at,
      sentiment_bias: t.sentiment_bias,
      sentiment_score: t.sentiment_score,
      contention_score: t.contention_analysis.contention_score,
      contention_type: t.contention_analysis.contention_type,
      has_emotional_triggers: t.contention_analysis.has_emotional_triggers,
      has_absolutes: t.contention_analysis.has_absolutes,
      has_us_vs_them: t.contention_analysis.has_us_vs_them,
      is_debunked: ['snopes', 'politifact', 'factcheck-org'].includes(t.source),
    }));

    // Store in database
    if (topicsForDB.length > 0) {
      const { data, error } = await supabase
        .from('trending_topics')
        .insert(topicsForDB)
        .select();

      if (error) {
        console.error('[TrendingFetch] ✗ Error storing topics:', error);
        throw error;
      }

      console.log(`[TrendingFetch] ✓ Stored ${data.length} topics in database`);

      return new Response(
        JSON.stringify({
          success: true,
          topicsFetched: allTopics.length,
          topicsAfterFiltering: filteredTopics.length,
          topicsStored: data.length,
          sources: enabledSources.map(s => s.name),
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    } else {
      console.log('[TrendingFetch] ℹ No topics passed filtering criteria');

      return new Response(
        JSON.stringify({
          success: true,
          topicsFetched: allTopics.length,
          topicsAfterFiltering: filteredTopics.length,
          topicsStored: 0,
          message: 'No topics passed filtering criteria',
          sources: enabledSources.map(s => s.name),
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }
  } catch (error) {
    const err = error as Error;
    console.error('[TrendingFetch] ✗✗✗ Fatal error:', err);
    return new Response(
      JSON.stringify({
        error: err.message,
        stack: err.stack,
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
});

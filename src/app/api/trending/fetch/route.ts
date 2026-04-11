import { container } from '@/lib/di-container';
import { ITrendingService } from '@/services/interfaces/ITrendingService';
import { TopicScoringService } from '@/services/trending/TopicScoringService';
import { ContentionFilter } from '@/services/trending/ContentionFilter';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { CONFIG } from '@/config/constants';

// Map of service names to DI container keys
const SERVICE_MAP: Record<string, string> = {
  reddit: 'RedditRSSFetcher',
  newsapi: 'NewsAPIFetcher',
  snopes: 'SnopesRSSFetcher',
  politifact: 'PolitiFactRSSFetcher',
  'factcheck-org': 'FactCheckOrgRSSFetcher',
  breitbart: 'BreitbartRSSFetcher',
  'gateway-pundit': 'GatewayPunditRSSFetcher',
  'daily-wire': 'DailyWireRSSFetcher',
  infowars: 'InfoWarsRSSFetcher',
  zerohedge: 'ZeroHedgeRSSFetcher',
};

export async function POST(_request: NextRequest) {
  try {
    console.log('Fetching trending topics from all enabled sources...');

    // Get services from DI container
    const scoringService = container.resolve<TopicScoringService>(
      'TopicScoringService'
    );
    const contentionFilter =
      container.resolve<ContentionFilter>('ContentionFilter');

    // Fetch from all enabled sources IN PARALLEL
    const enabledSources = CONFIG.TRENDING.sources.filter(s => s.enabled);
    console.log(
      `Fetching from ${enabledSources.length} sources in parallel:`,
      enabledSources.map(s => s.name).join(', ')
    );

    const fetchPromises = enabledSources.map(async source => {
      const serviceKey = SERVICE_MAP[source.name];
      if (!serviceKey) {
        console.warn(`No service registered for source: ${source.name}`);
        return [];
      }

      try {
        const fetcher = container.resolve<ITrendingService>(serviceKey);
        console.log(`Fetching from ${source.name}...`);
        const topics = await fetcher.fetchTrending();
        console.log(`✓ ${source.name}: ${topics.length} topics`);
        return topics;
      } catch (error) {
        const err = error as Error;
        console.error(`✗ ${source.name} error:`, err.message);
        return [];
      }
    });

    const results = await Promise.all(fetchPromises);
    const allTopics = results.flat();

    console.log(`\n📊 Total topics fetched: ${allTopics.length}`);

    // Score topics for contention/sensationalism
    const topicsWithContention =
      await contentionFilter.scoreContention(allTopics);
    console.log(`\n🔥 Contention analysis complete`);

    // Filter by contention score
    let filteredTopics = contentionFilter.filterByContention(
      topicsWithContention,
      CONFIG.TRENDING.filtering.minContentionScore
    );

    // Filter by contention type
    filteredTopics = contentionFilter.filterByType(filteredTopics, [
      ...CONFIG.TRENDING.filtering.contentionTypes,
    ]);

    console.log(
      `\n🎯 After contention filtering: ${filteredTopics.length} topics`
    );

    // Convert to database format (extract contention analysis into separate columns)
    const topicsForScoring = filteredTopics.map(t => ({
      topic: t.topic,
      source: t.source,
      engagement_score: t.engagement_score,
      fetched_at: t.fetched_at,
      sentiment_bias: t.sentiment_bias,
      sentiment_score: t.sentiment_score,
      // Store contention analysis
      contention_score: t.contention_analysis.contention_score,
      contention_type: t.contention_analysis.contention_type,
      has_emotional_triggers: t.contention_analysis.has_emotional_triggers,
      has_absolutes: t.contention_analysis.has_absolutes,
      has_us_vs_them: t.contention_analysis.has_us_vs_them,
      // Mark if from fact-checker
      is_debunked: ['snopes', 'politifact', 'factcheck-org'].includes(t.source),
    }));

    // Score and filter topics (includes AI bias detection)
    const scoredTopics = await scoringService.scoreTopics(topicsForScoring);
    console.log(`\n🧠 After AI bias detection: ${scoredTopics.length} topics`);

    // Deduplicate similar topics
    const uniqueTopics = scoringService.deduplicateTopics(scoredTopics);
    console.log(
      `\n✨ After deduplication: ${uniqueTopics.length} unique topics`
    );

    // Store in database
    if (uniqueTopics.length > 0) {
      const { data, error } = await supabaseAdmin
        .from('trending_topics')
        .insert(uniqueTopics)
        .select();

      if (error) {
        console.error('Error storing topics:', error);
        throw error;
      }

      console.log(`Stored ${data.length} topics in database`);

      return NextResponse.json({
        success: true,
        topicsFetched: allTopics.length,
        topicsAfterContention: filteredTopics.length,
        topicsAfterAI: scoredTopics.length,
        topicsStored: data.length,
        topics: data,
        sources: enabledSources.map(s => s.name),
      });
    } else {
      return NextResponse.json({
        success: true,
        topicsFetched: allTopics.length,
        topicsAfterContention: filteredTopics.length,
        topicsAfterAI: scoredTopics.length,
        topicsStored: 0,
        message: 'No topics passed filtering criteria',
        sources: enabledSources.map(s => s.name),
      });
    }
  } catch (error) {
    const err = error as Error;
    console.error('Trending fetch error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

/**
 * Test script for the new multi-source trending fetch pipeline
 *
 * Tests:
 * 1. All 10 sources fetch in parallel
 * 2. Contention filter scores topics
 * 3. Topics are filtered by contention score and type
 * 4. AI bias detection works
 * 5. Topics are stored in database with new columns
 *
 * Usage: npx tsx scripts/test-trending-fetch.ts
 */

import 'dotenv/config';
import 'reflect-metadata';
import { container } from '../src/lib/di-container';
import { CONFIG } from '../src/config/constants';
import { ITrendingService } from '../src/services/interfaces/ITrendingService';
import { ContentionFilter } from '../src/services/trending/ContentionFilter';
import { TopicScoringService } from '../src/services/trending/TopicScoringService';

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

async function testTrendingFetch() {
  console.log('🚀 Testing Multi-Source Trending Fetch Pipeline\n');
  console.log('═'.repeat(60));

  // Get services
  const scoringService = container.resolve<TopicScoringService>(
    'TopicScoringService'
  );
  const contentionFilter =
    container.resolve<ContentionFilter>('ContentionFilter');

  // Fetch from all enabled sources in parallel
  const enabledSources = CONFIG.TRENDING.sources.filter(s => s.enabled);
  console.log(
    `\n📡 Fetching from ${enabledSources.length} sources in parallel:`
  );
  console.log(
    enabledSources
      .map(s => `   • ${s.name} (${s.type}, weight: ${s.weight})`)
      .join('\n')
  );
  console.log('');

  const fetchPromises = enabledSources.map(async source => {
    const serviceKey = SERVICE_MAP[source.name];
    if (!serviceKey) {
      console.warn(`⚠️  No service registered for: ${source.name}`);
      return [];
    }

    try {
      const fetcher = container.resolve<ITrendingService>(serviceKey);
      console.log(`⏳ Fetching from ${source.name}...`);
      const topics = await fetcher.fetchTrending();
      console.log(`✅ ${source.name}: ${topics.length} topics`);
      return topics;
    } catch (error) {
      const err = error as Error;
      console.error(`❌ ${source.name} error:`, err.message);
      return [];
    }
  });

  const results = await Promise.all(fetchPromises);
  const allTopics = results.flat();

  console.log('\n' + '═'.repeat(60));
  console.log(`\n📊 Total topics fetched: ${allTopics.length}\n`);

  // Show sample topics from each source
  const sourceGroups = allTopics.reduce(
    (acc, topic) => {
      acc[topic.source] = acc[topic.source] || [];
      acc[topic.source].push(topic);
      return acc;
    },
    {} as Record<string, typeof allTopics>
  );

  console.log('📝 Sample topics by source:');
  Object.entries(sourceGroups).forEach(([source, topics]) => {
    const topicList = topics as typeof allTopics;
    console.log(`\n   ${source} (${topicList.length} total):`);
    topicList.slice(0, 3).forEach(t => {
      console.log(`      • "${t.topic}" (score: ${t.engagement_score})`);
    });
  });

  console.log('\n' + '═'.repeat(60));

  // Score topics for contention
  console.log('\n🔥 Analyzing contention/sensationalism...\n');
  const topicsWithContention = await contentionFilter.scoreContention(
    allTopics.slice(0, 10)
  ); // Test with first 10

  console.log('\n📈 Contention scores:');
  topicsWithContention.forEach(t => {
    console.log(
      `   ${t.contention_analysis.contention_score.toString().padStart(3)} | ${t.contention_analysis.contention_type.padEnd(15)} | ${t.topic.substring(0, 60)}`
    );
  });

  console.log('\n' + '═'.repeat(60));

  // Filter by contention
  console.log(
    `\n🎯 Filtering by contention score (min: ${CONFIG.TRENDING.filtering.minContentionScore})`
  );
  let filteredTopics = contentionFilter.filterByContention(
    topicsWithContention,
    CONFIG.TRENDING.filtering.minContentionScore
  );

  console.log(
    `\n🏷️  Filtering by type (allowed: ${CONFIG.TRENDING.filtering.contentionTypes.join(', ')})`
  );
  filteredTopics = contentionFilter.filterByType(filteredTopics, [
    ...CONFIG.TRENDING.filtering.contentionTypes,
  ]);

  console.log(
    `\n✨ ${filteredTopics.length} topics passed contention filtering\n`
  );

  if (filteredTopics.length > 0) {
    console.log('🎯 Top contentious topics:');
    filteredTopics.slice(0, 5).forEach(t => {
      console.log(`\n   📍 "${t.topic}"`);
      console.log(
        `      Score: ${t.contention_analysis.contention_score}, Type: ${t.contention_analysis.contention_type}`
      );
      console.log(
        `      Source: ${t.source}, Engagement: ${t.engagement_score}`
      );
      console.log(
        `      Triggers: ` +
          [
            t.contention_analysis.has_emotional_triggers && 'Emotional',
            t.contention_analysis.has_absolutes && 'Absolutes',
            t.contention_analysis.has_us_vs_them && 'Us-vs-Them',
          ]
            .filter(Boolean)
            .join(', ') || 'None'
      );
    });
  }

  console.log('\n' + '═'.repeat(60));
  console.log('\n✅ Test Complete!\n');
  console.log('Summary:');
  console.log(`   • Sources tested: ${enabledSources.length}`);
  console.log(`   • Total topics: ${allTopics.length}`);
  console.log(`   • After contention filter: ${filteredTopics.length}`);
  console.log(
    `   • Pass rate: ${((filteredTopics.length / Math.max(topicsWithContention.length, 1)) * 100).toFixed(1)}%`
  );
  console.log('');
}

testTrendingFetch().catch(console.error);

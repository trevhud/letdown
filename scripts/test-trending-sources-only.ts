/**
 * Lightweight test for trending sources (no database required)
 * Tests that all RSS feeds are accessible and returning data
 *
 * Usage: npx tsx scripts/test-trending-sources-only.ts
 */

import 'reflect-metadata';
import { SnopesRSSFetcher } from '../src/services/trending/SnopesRSSFetcher';
import { PolitiFactRSSFetcher } from '../src/services/trending/PolitiFactRSSFetcher';
import { FactCheckOrgRSSFetcher } from '../src/services/trending/FactCheckOrgRSSFetcher';
import { BreitbartRSSFetcher } from '../src/services/trending/BreitbartRSSFetcher';
import { GatewayPunditRSSFetcher } from '../src/services/trending/GatewayPunditRSSFetcher';
import { DailyWireRSSFetcher } from '../src/services/trending/DailyWireRSSFetcher';
import { InfoWarsRSSFetcher } from '../src/services/trending/InfoWarsRSSFetcher';
import { ZeroHedgeRSSFetcher } from '../src/services/trending/ZeroHedgeRSSFetcher';

async function testSources() {
  console.log('🚀 Testing Trending Sources (No Database)\n');
  console.log('═'.repeat(60));

  const sources = [
    { name: 'Snopes', fetcher: new SnopesRSSFetcher() },
    { name: 'PolitiFact', fetcher: new PolitiFactRSSFetcher() },
    { name: 'FactCheck.org', fetcher: new FactCheckOrgRSSFetcher() },
    { name: 'Breitbart', fetcher: new BreitbartRSSFetcher() },
    { name: 'Gateway Pundit', fetcher: new GatewayPunditRSSFetcher() },
    { name: 'Daily Wire', fetcher: new DailyWireRSSFetcher() },
    { name: 'InfoWars', fetcher: new InfoWarsRSSFetcher() },
    { name: 'ZeroHedge', fetcher: new ZeroHedgeRSSFetcher() },
  ];

  console.log(`\n📡 Testing ${sources.length} sources in parallel...\n`);

  const results = await Promise.allSettled(
    sources.map(async ({ name, fetcher }) => {
      try {
        const topics = await fetcher.fetchTrending();
        return { name, topics, error: null };
      } catch (error) {
        const err = error as Error;
        return { name, topics: [], error: err.message };
      }
    })
  );

  let successCount = 0;
  let totalTopics = 0;

  results.forEach((result, idx) => {
    if (result.status === 'fulfilled') {
      const { name, topics, error } = result.value;

      if (error) {
        console.log(`❌ ${name}: ${error}`);
      } else {
        console.log(`✅ ${name}: ${topics.length} topics`);
        successCount++;
        totalTopics += topics.length;

        // Show sample topics
        if (topics.length > 0) {
          console.log(`   Sample topics:`);
          topics.slice(0, 3).forEach(t => {
            console.log(
              `      • "${t.topic.substring(0, 70)}${t.topic.length > 70 ? '...' : ''}"`
            );
          });
        }
        console.log('');
      }
    } else {
      const { name } = sources[idx];
      console.log(`❌ ${name}: ${result.reason}`);
    }
  });

  console.log('═'.repeat(60));
  console.log('\n📊 Summary:');
  console.log(`   • Sources tested: ${sources.length}`);
  console.log(`   • Successful: ${successCount}`);
  console.log(`   • Failed: ${sources.length - successCount}`);
  console.log(`   • Total topics: ${totalTopics}`);
  console.log(
    `   • Success rate: ${((successCount / sources.length) * 100).toFixed(1)}%`
  );
  console.log('');

  if (successCount === sources.length) {
    console.log('✅ All sources working!\n');
  } else {
    console.log('⚠️  Some sources failed. Check errors above.\n');
  }
}

testSources().catch(console.error);

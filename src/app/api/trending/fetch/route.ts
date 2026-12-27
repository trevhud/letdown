import { container } from '@/lib/di-container';
import { ITrendingService } from '@/services/interfaces/ITrendingService';
import { TopicScoringService } from '@/services/trending/TopicScoringService';
import { ContentionFilter } from '@/services/trending/ContentionFilter';
import { getDB, newId, nowIso } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { CONFIG } from '@/config/constants';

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

    const scoringService = container.resolve<TopicScoringService>(
      'TopicScoringService'
    );
    const contentionFilter =
      container.resolve<ContentionFilter>('ContentionFilter');

    const enabledSources = CONFIG.TRENDING.sources.filter(s => s.enabled);

    const fetchPromises = enabledSources.map(async source => {
      const serviceKey = SERVICE_MAP[source.name];
      if (!serviceKey) return [];
      try {
        const fetcher = container.resolve<ITrendingService>(serviceKey);
        const topics = await fetcher.fetchTrending();
        return topics;
      } catch (error) {
        const err = error as Error;
        console.error(`✗ ${source.name} error:`, err.message);
        return [];
      }
    });

    const results = await Promise.all(fetchPromises);
    const allTopics = results.flat();

    const topicsWithContention =
      await contentionFilter.scoreContention(allTopics);

    let filteredTopics = contentionFilter.filterByContention(
      topicsWithContention,
      CONFIG.TRENDING.filtering.minContentionScore
    );
    filteredTopics = contentionFilter.filterByType(filteredTopics, [
      ...CONFIG.TRENDING.filtering.contentionTypes,
    ]);

    const topicsForScoring = filteredTopics.map(t => ({
      topic: t.topic,
      source: t.source,
      source_url: t.source_url || null,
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

    const scoredTopics = await scoringService.scoreTopics(topicsForScoring);
    const uniqueTopics = scoringService.deduplicateTopics(scoredTopics);

    if (uniqueTopics.length > 0) {
      const db = await getDB();
      const now = nowIso();
      const stored: Array<Record<string, unknown>> = [];
      const stmt = db.prepare(
        `INSERT INTO trending_topics (
           id, topic, source, source_url, engagement_score, fetched_at,
           sentiment_bias, sentiment_score, contention_score, contention_type,
           has_emotional_triggers, has_absolutes, has_us_vs_them, is_debunked, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      const batch = uniqueTopics.map(t => {
        const id = newId();
        stored.push({ id, ...t });
        return stmt.bind(
          id,
          t.topic,
          t.source,
          t.source_url || null,
          t.engagement_score ?? 0,
          t.fetched_at || now,
          t.sentiment_bias || null,
          t.sentiment_score ?? 0,
          t.contention_score ?? 0,
          t.contention_type || null,
          t.has_emotional_triggers ? 1 : 0,
          t.has_absolutes ? 1 : 0,
          t.has_us_vs_them ? 1 : 0,
          t.is_debunked ? 1 : 0,
          now
        );
      });
      await db.batch(batch);

      return NextResponse.json({
        success: true,
        topicsFetched: allTopics.length,
        topicsAfterContention: filteredTopics.length,
        topicsAfterAI: scoredTopics.length,
        topicsStored: stored.length,
        topics: stored,
        sources: enabledSources.map(s => s.name),
      });
    }

    return NextResponse.json({
      success: true,
      topicsFetched: allTopics.length,
      topicsAfterContention: filteredTopics.length,
      topicsAfterAI: scoredTopics.length,
      topicsStored: 0,
      message: 'No topics passed filtering criteria',
      sources: enabledSources.map(s => s.name),
    });
  } catch (error) {
    const err = error as Error;
    console.error('Trending fetch error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

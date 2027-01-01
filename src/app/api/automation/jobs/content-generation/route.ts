import { NextRequest, NextResponse } from 'next/server';
import { getDB, newId, nowIso } from '@/lib/db';

const DEDUP_WINDOW_MS = 72 * 60 * 60 * 1000;
const ENTITY_CLUSTER_WINDOW_MS = 24 * 60 * 60 * 1000;
const JACCARD_DUPLICATE_THRESHOLD = 0.4;
const SHORT_TOPIC_MAX_TOKENS = 5;
const SHORT_TOPIC_MIN_OVERLAP = 2;
const MAX_ENTITY_CLUSTER_24H = 2;

// Standard English stopwords and generic news filler (never strip proper nouns)
const STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'in',
  'of',
  'to',
  'for',
  'on',
  'with',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'and',
  'or',
  'but',
  'not',
  'no',
  'that',
  'this',
  'these',
  'those',
  'from',
  'by',
  'at',
  'as',
  'it',
  'its',
  'into',
  'about',
  'after',
  'before',
  'over',
  'under',
  'up',
  'out',
  'off',
  'down',
  'how',
  'why',
  'what',
  'who',
  'when',
  'where',
  'which',
  'while',
  'will',
  'would',
  'could',
  'should',
  'can',
  'may',
  'might',
  'has',
  'have',
  'had',
  'do',
  'does',
  'did',
  'his',
  'her',
  'their',
  'our',
  'your',
  'my',
  'he',
  'she',
  'they',
  'we',
  'you',
  'him',
  'them',
  'all',
  'any',
  'more',
  'most',
  'some',
  'such',
  'than',
  'then',
  'there',
  'here',
  'just',
  'now',
  'also',
  'still',
  'even',
  'new',
  'says',
  'say',
  'said',
  'report',
  'reports',
  'news',
  'breaking',
  'latest',
  'update',
  'watch',
  'video',
]);

// Generic high-frequency nouns/verbs that shouldn't trigger the 24h single-subject cap
const GENERIC_CLUSTER_TOKENS = new Set([
  'president',
  'government',
  'officials',
  'official',
  'american',
  'americans',
  'national',
  'federal',
  'country',
  'people',
  'million',
  'billion',
  'percent',
  'years',
  'year',
  'state',
  'states',
  'united',
  'white',
  'house',
  'public',
  'court',
  'media',
  'voters',
  'election',
  'policy',
  'bill',
  'plan',
  'vote',
  'world',
  'claims',
  'claim',
  'shows',
  'makes',
  'takes',
  'calls',
  'wants',
  'first',
]);

function tokenizeTopic(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();

  const tokens = normalized
    .split(/\s+/)
    .filter(token => token.length >= 2 && !STOPWORDS.has(token));

  return new Set(tokens);
}

function tokenOverlapCount(a: Set<string>, b: Set<string>): number {
  let overlap = 0;
  for (const token of a) {
    if (b.has(token)) overlap++;
  }
  return overlap;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  const intersection = tokenOverlapCount(a, b);
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function isDuplicateTokenSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) return false;
  if (jaccardSimilarity(a, b) >= JACCARD_DUPLICATE_THRESHOLD) {
    return true;
  }
  if (
    Math.min(a.size, b.size) <= SHORT_TOPIC_MAX_TOKENS &&
    tokenOverlapCount(a, b) >= SHORT_TOPIC_MIN_OVERLAP
  ) {
    return true;
  }
  return false;
}

function getClusterTokens(tokens: Set<string>): string[] {
  const result: string[] = [];
  for (const token of tokens) {
    if (token.length >= 4 && !GENERIC_CLUSTER_TOKENS.has(token)) {
      result.push(token);
    }
  }
  return result;
}

function verifyApiSecret(request: NextRequest): boolean {
  const apiSecret = request.headers.get('x-api-secret');
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    console.warn('[ContentGen] CRON_SECRET not configured');
    return false;
  }
  return apiSecret === expectedSecret;
}

export async function POST(request: NextRequest) {
  try {
    if (!verifyApiSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      batch_size?: number;
    };
    const batchSize = body.batch_size ?? 10;

    const db = await getDB();
    const { results: existingTopics } = await db
      .prepare(
        `SELECT id, topic, sentiment_bias, contention_score
         FROM trending_topics
         ORDER BY contention_score DESC, engagement_score DESC
         LIMIT ?`
      )
      .bind(batchSize * 5)
      .all<{
        id: string;
        topic: string;
        sentiment_bias: string | null;
        contention_score: number | null;
      }>();

    if (!existingTopics || existingTopics.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No trending topics available. Run /api/trending/fetch first.',
        topicsAvailable: 0,
        queued: 0,
      });
    }

    const nowMs = Date.now();
    const cutoff72hIso = new Date(nowMs - DEDUP_WINDOW_MS).toISOString();
    const cutoff24hIso = new Date(
      nowMs - ENTITY_CLUSTER_WINDOW_MS
    ).toISOString();

    const [existingQueueRes, recentQueueRes, recentGeneratedRes] =
      await Promise.all([
        db
          .prepare(
            "SELECT topic_id FROM content_generation_queue WHERE status IN ('pending', 'processing', 'completed')"
          )
          .all<{ topic_id: string | null }>(),
        db
          .prepare(
            `SELECT topic_id, topic, created_at
             FROM content_generation_queue
             WHERE created_at >= ?`
          )
          .bind(cutoff72hIso)
          .all<{
            topic_id: string | null;
            topic: string;
            created_at: string;
          }>(),
        db
          .prepare(
            `SELECT gc.topic_id, gc.headline, t.topic AS source_topic, gc.created_at
             FROM generated_content gc
             LEFT JOIN trending_topics t ON gc.topic_id = t.id
             WHERE gc.created_at >= ?`
          )
          .bind(cutoff72hIso)
          .all<{
            topic_id: string | null;
            headline: string;
            source_topic: string | null;
            created_at: string;
          }>(),
      ]);

    const queuedTopicIds = new Set(
      (existingQueueRes.results || []).map(q => q.topic_id).filter(Boolean)
    );

    const recentTokenSets: Set<string>[] = [];
    const recent24hTokenCounts = new Map<string, number>();
    const counted24hKeys = new Set<string>();

    const recordRecentText = (
      text: string | null | undefined,
      createdAt: string,
      dedupKey: string
    ) => {
      if (!text) return;
      const tokens = tokenizeTopic(text);
      if (tokens.size === 0) return;
      recentTokenSets.push(tokens);

      if (createdAt >= cutoff24hIso && !counted24hKeys.has(dedupKey)) {
        counted24hKeys.add(dedupKey);
        for (const token of getClusterTokens(tokens)) {
          recent24hTokenCounts.set(
            token,
            (recent24hTokenCounts.get(token) ?? 0) + 1
          );
        }
      }
    };

    for (const row of recentQueueRes.results || []) {
      recordRecentText(
        row.topic,
        row.created_at,
        row.topic_id ? `topic:${row.topic_id}` : `queue:${row.topic}`
      );
    }

    for (const row of recentGeneratedRes.results || []) {
      const key = row.topic_id
        ? `topic:${row.topic_id}`
        : `gen:${row.headline}`;
      recordRecentText(row.source_topic, row.created_at, key);
      recordRecentText(row.headline, row.created_at, key);
    }

    const availableTopics = existingTopics.filter(
      t => !queuedTopicIds.has(t.id)
    );

    const topicsToQueue: typeof availableTopics = [];
    const selectedTokenSets: Set<string>[] = [];
    let skippedDuplicates = 0;

    for (const candidate of availableTopics) {
      if (topicsToQueue.length >= batchSize) break;

      const candidateTokens = tokenizeTopic(candidate.topic);
      const isSimilarToRecent = recentTokenSets.some(existing =>
        isDuplicateTokenSet(candidateTokens, existing)
      );
      const isSimilarToBatch = selectedTokenSets.some(selected =>
        isDuplicateTokenSet(candidateTokens, selected)
      );
      const exceeds24hClusterCap = getClusterTokens(candidateTokens).some(
        token => (recent24hTokenCounts.get(token) ?? 0) >= MAX_ENTITY_CLUSTER_24H
      );

      if (isSimilarToRecent || isSimilarToBatch || exceeds24hClusterCap) {
        skippedDuplicates++;
        continue;
      }

      topicsToQueue.push(candidate);
      selectedTokenSets.push(candidateTokens);
      for (const token of getClusterTokens(candidateTokens)) {
        recent24hTokenCounts.set(
          token,
          (recent24hTokenCounts.get(token) ?? 0) + 1
        );
      }
    }

    const now = nowIso();
    const results: Array<{
      topic: string;
      queueId?: string;
      success: boolean;
      error?: string;
    }> = [];

    for (let index = 0; index < topicsToQueue.length; index++) {
      const topicData = topicsToQueue[index];
      const baseSentiment = index % 2 === 0 ? 'left' : 'right';
      const sentiment: 'left' | 'right' =
        topicData.sentiment_bias === 'left' ||
        topicData.sentiment_bias === 'right'
          ? topicData.sentiment_bias
          : baseSentiment;

      const queueId = newId();
      try {
        await db
          .prepare(
            `INSERT INTO content_generation_queue (
               id, topic_id, topic, sentiment, status, priority, attempts, max_attempts, created_at
             ) VALUES (?, ?, ?, ?, 'pending', ?, 0, 3, ?)`
          )
          .bind(
            queueId,
            topicData.id,
            topicData.topic,
            sentiment,
            topicData.contention_score || 0,
            now
          )
          .run();
        results.push({ topic: topicData.topic, queueId, success: true });
      } catch (err) {
        results.push({
          topic: topicData.topic,
          success: false,
          error: err instanceof Error ? err.message : 'Failed to queue',
        });
      }
    }

    const successCount = results.filter(r => r.success).length;
    return NextResponse.json({
      success: true,
      message: `Queued ${successCount} of ${topicsToQueue.length} topics for content generation`,
      topicsAvailable: existingTopics.length,
      topicsNotQueued: availableTopics.length,
      skippedDuplicates,
      queued: successCount,
      results,
    });
  } catch (error) {
    console.error('[ContentGen] Error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to process content generation job',
      },
      { status: 500 }
    );
  }
}

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const backupDir =
  process.env.BACKUP_DIR ||
  '/Users/Trevor.Hudson/Personal/supabase-backups/letdown';
const args = new Set(process.argv.slice(2));
const isRemote = args.has('--remote');
const skipImages = args.has('--skip-images');
const skipDb = args.has('--skip-db');
const targetFlag = isRemote ? '--remote' : '--local';

const SUPABASE_STORAGE_PREFIX =
  'https://koillduikfsihqmwsxvq.supabase.co/storage/v1/object/public/post-images/';

function readJson<T>(filename: string): T {
  const filePath = path.join(backupDir, filename);
  if (!fs.existsSync(filePath)) return [] as unknown as T;
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function sqlVal(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'object') {
    const json = JSON.stringify(v);
    return `'${json.replace(/'/g, "''")}'`;
  }
  return `'${String(v).replace(/'/g, "''")}'`;
}

function rewriteImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith(SUPABASE_STORAGE_PREFIX)) {
    const key = url.slice(SUPABASE_STORAGE_PREFIX.length);
    return `/api/images/${key}`;
  }
  return url;
}

function insertStmt(table: string, columns: string[], values: unknown[]): string {
  return `INSERT OR REPLACE INTO "${table}" (${columns.map(c => `"${c}"`).join(', ')}) VALUES (${values.map(sqlVal).join(', ')});`;
}

function mimeFromFilename(name: string): string {
  const ext = path.extname(name).toLowerCase();
  if (ext === '.webp') return 'image/webp';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.gif') return 'image/gif';
  return 'application/octet-stream';
}

function importImages() {
  const imagesDir = path.join(backupDir, 'storage', 'post-images');
  const files = fs
    .readdirSync(imagesDir)
    .filter(f => !f.startsWith('.') && fs.statSync(path.join(imagesDir, f)).isFile());

  console.log(`Uploading ${files.length} images to R2 (${targetFlag})...`);
  let uploaded = 0;
  for (const file of files) {
    const fullPath = path.join(imagesDir, file);
    const contentType = mimeFromFilename(file);
    execFileSync(
      'wrangler',
      [
        'r2',
        'object',
        'put',
        `letdown-images/${file}`,
        `--file=${fullPath}`,
        `--content-type=${contentType}`,
        targetFlag,
      ],
      { stdio: 'pipe', env: { ...process.env, CI: 'true' } }
    );
    uploaded++;
    if (uploaded % 25 === 0 || uploaded === files.length) {
      console.log(`  R2 upload progress: ${uploaded}/${files.length}`);
    }
  }
}

function importDatabase() {
  console.log(`Building D1 import SQL (${targetFlag})...`);
  const stmts: string[] = ['PRAGMA foreign_keys = OFF;'];

  // 1. Auth users (Better Auth user table; password set separately via set-admin-password or signup)
  const authData = readJson<{ users?: Array<Record<string, unknown>> }>('auth_users.json');
  const authUsers = authData.users ?? [];
  for (const u of authUsers) {
    const email = String(u.email || '').toLowerCase();
    const now = String(u.created_at || new Date().toISOString());
    stmts.push(
      insertStmt(
        'user',
        ['id', 'name', 'email', 'emailVerified', 'image', 'createdAt', 'updatedAt'],
        [u.id, email.split('@')[0] || 'Admin', email, 1, null, now, String(u.updated_at || now)]
      )
    );
  }

  // 2. Load core tables
  const generatedContent = readJson<Array<Record<string, unknown>>>('generated_content.json');
  const allTopics = readJson<Array<Record<string, unknown>>>('trending_topics.json');
  const allQueue = readJson<Array<Record<string, unknown>>>('content_generation_queue.json');
  const facebookPages = readJson<Array<Record<string, unknown>>>('facebook_pages.json');
  const posts = readJson<Array<Record<string, unknown>>>('posts.json');
  const donations = readJson<Array<Record<string, unknown>>>('donations.json');
  const clicks = readJson<Array<Record<string, unknown>>>('clicks.json');
  const engagements = readJson<Array<Record<string, unknown>>>('engagements.json');
  const schedules = readJson<Array<Record<string, unknown>>>('automation_schedules.json');
  const automationConfig = readJson<Array<Record<string, unknown>>>('automation_config.json');
  const configRows = readJson<Array<Record<string, unknown>>>('config.json');
  const rotationState = readJson<Array<Record<string, unknown>>>('account_rotation_state.json');
  const dryRunPosts = readJson<Array<Record<string, unknown>>>('dry_run_posts.json');
  const facebookTokens = readJson<Array<Record<string, unknown>>>('facebook_tokens.json');

  // Filter queue: keep all pending/processing + 50 most recent completed/failed
  const pendingQueue = allQueue.filter(
    q => q.status === 'pending' || q.status === 'processing'
  );
  const recentDoneQueue = allQueue
    .filter(q => q.status !== 'pending' && q.status !== 'processing')
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .slice(0, 50);
  const queueToImport = [...pendingQueue, ...recentDoneQueue];

  // Filter trending_topics: all referenced by generated_content or queueToImport + 200 most recent
  const referencedTopicIds = new Set<string>();
  for (const c of generatedContent) {
    if (c.topic_id) referencedTopicIds.add(String(c.topic_id));
  }
  for (const q of queueToImport) {
    if (q.topic_id) referencedTopicIds.add(String(q.topic_id));
  }
  const sortedTopics = [...allTopics].sort((a, b) =>
    String(b.fetched_at || b.created_at || '').localeCompare(
      String(a.fetched_at || a.created_at || '')
    )
  );
  const recentTopicIds = new Set(sortedTopics.slice(0, 200).map(t => String(t.id)));
  const topicsToImport = allTopics.filter(
    t => referencedTopicIds.has(String(t.id)) || recentTopicIds.has(String(t.id))
  );

  console.log(
    `  Importing: ${topicsToImport.length}/${allTopics.length} trending_topics, ` +
      `${generatedContent.length} generated_content, ${facebookPages.length} facebook_pages, ` +
      `${posts.length} posts, ${donations.length} donations, ${schedules.length} schedules (paused), ` +
      `${queueToImport.length}/${allQueue.length} queue items`
  );

  for (const t of topicsToImport) {
    stmts.push(
      insertStmt(
        'trending_topics',
        [
          'id', 'topic', 'source', 'source_url', 'sentiment_bias', 'sentiment_score',
          'engagement_score', 'contention_score', 'contention_type', 'is_debunked',
          'has_emotional_triggers', 'has_absolutes', 'has_us_vs_them', 'fetched_at', 'created_at',
        ],
        [
          t.id, t.topic, t.source, t.source_url, t.sentiment_bias, t.sentiment_score,
          t.engagement_score, t.contention_score, t.contention_type, t.is_debunked,
          t.has_emotional_triggers, t.has_absolutes, t.has_us_vs_them,
          t.fetched_at || new Date().toISOString(),
          t.created_at || new Date().toISOString(),
        ]
      )
    );
  }

  for (const c of generatedContent) {
    stmts.push(
      insertStmt(
        'generated_content',
        [
          'id', 'topic_id', 'headline', 'slug', 'image_url', 'replicate_url',
          'image_source', 'image_license', 'image_attribution', 'image_license_url',
          'person_mentioned', 'sentiment', 'explainer_text', 'manipulation_tactics',
          'sources', 'source_url', 'status', 'reviewed_at', 'reviewed_by',
          'ai_model', 'ai_provider', 'ai_temperature', 'prompt_variant', 'created_at',
        ],
        [
          c.id, c.topic_id, c.headline, c.slug,
          rewriteImageUrl(c.image_url as string | null),
          c.replicate_url, c.image_source, c.image_license, c.image_attribution,
          c.image_license_url, c.person_mentioned, c.sentiment, c.explainer_text,
          c.manipulation_tactics ? JSON.stringify(c.manipulation_tactics) : null,
          c.sources ? JSON.stringify(c.sources) : null,
          c.source_url, c.status, c.reviewed_at, c.reviewed_by,
          c.ai_model, c.ai_provider, c.ai_temperature, c.prompt_variant,
          c.created_at || new Date().toISOString(),
        ]
      )
    );
  }

  for (const p of facebookPages) {
    stmts.push(
      insertStmt(
        'facebook_pages',
        [
          'id', 'page_id', 'page_name', 'access_token', 'token_expires_at',
          'category', 'status', 'posts_count', 'posts_today', 'last_post_at',
          'sentiment_bias', 'paired_page_id', 'created_at',
        ],
        [
          p.id, p.page_id, p.page_name, p.access_token, p.token_expires_at,
          p.category, p.status, p.posts_count, p.posts_today, p.last_post_at,
          p.sentiment_bias, p.paired_page_id, p.created_at || new Date().toISOString(),
        ]
      )
    );
  }

  for (const t of facebookTokens) {
    stmts.push(
      insertStmt(
        'facebook_tokens',
        ['id', 'page_id', 'access_token', 'expires_at', 'last_refreshed_at', 'status'],
        [t.id, t.page_id, t.access_token, t.expires_at, t.last_refreshed_at, t.status]
      )
    );
  }

  for (const p of posts) {
    stmts.push(
      insertStmt(
        'posts',
        [
          'id', 'content_id', 'platform', 'account_id', 'account_name', 'page_id',
          'platform_post_id', 'post_url', 'status', 'utm_source', 'utm_account',
          'utm_model', 'utm_variant', 'posted_at', 'created_at',
        ],
        [
          p.id, p.content_id, p.platform, p.account_id, p.account_name, p.page_id,
          p.platform_post_id, p.post_url, p.status, p.utm_source, p.utm_account,
          p.utm_model, p.utm_variant, p.posted_at, p.created_at || new Date().toISOString(),
        ]
      )
    );
  }

  for (const d of donations) {
    stmts.push(
      insertStmt(
        'donations',
        ['id', 'post_id', 'amount', 'currency', 'stripe_session_id', 'status', 'donor_email', 'created_at'],
        [d.id, d.post_id, d.amount, d.currency, d.stripe_session_id, d.status, d.donor_email, d.created_at || new Date().toISOString()]
      )
    );
  }

  for (const c of clicks) {
    stmts.push(
      insertStmt(
        'clicks',
        ['id', 'post_id', 'clicked_at', 'user_agent', 'referrer', 'session_id', 'utm_source', 'utm_account', 'utm_model', 'utm_variant', 'time_on_page', 'scroll_depth'],
        [c.id, c.post_id, c.clicked_at, c.user_agent, c.referrer, c.session_id, c.utm_source, c.utm_account, c.utm_model, c.utm_variant, c.time_on_page, c.scroll_depth]
      )
    );
  }

  for (const e of engagements) {
    stmts.push(
      insertStmt(
        'engagements',
        ['id', 'post_id', 'type', 'platform_data', 'created_at'],
        [e.id, e.post_id, e.type, e.platform_data ? JSON.stringify(e.platform_data) : null, e.created_at]
      )
    );
  }

  for (const s of schedules) {
    stmts.push(
      insertStmt(
        'automation_schedules',
        [
          'id', 'job_name', 'enabled', 'cron_schedule', 'jitter_enabled',
          'jitter_min_seconds', 'jitter_max_seconds', 'batch_size',
          'last_run_at', 'next_run_at', 'schedule_times', 'total_runs',
          'updated_at', 'updated_by',
        ],
        [
          s.id,
          s.job_name,
          0, // Paused on Cloudflare until verified & cut over
          s.cron_schedule,
          s.jitter_enabled ? 1 : 0,
          s.jitter_min_seconds,
          s.jitter_max_seconds,
          s.batch_size,
          s.last_run_at,
          s.next_run_at,
          s.schedule_times ? JSON.stringify(s.schedule_times) : null,
          s.total_runs,
          s.updated_at || new Date().toISOString(),
          s.updated_by,
        ]
      )
    );
  }

  for (const a of automationConfig) {
    stmts.push(
      insertStmt(
        'automation_config',
        ['key', 'value', 'updated_at'],
        [a.key, a.value, a.updated_at || new Date().toISOString()]
      )
    );
  }

  for (const c of configRows) {
    stmts.push(
      insertStmt(
        'config',
        ['key', 'value', 'updated_at'],
        [c.key, JSON.stringify(c.value), c.updated_at || new Date().toISOString()]
      )
    );
  }

  for (const r of rotationState) {
    stmts.push(
      insertStmt(
        'account_rotation_state',
        ['platform', 'current_index', 'last_used_at'],
        [r.platform, r.current_index, r.last_used_at || new Date().toISOString()]
      )
    );
  }

  for (const d of dryRunPosts) {
    stmts.push(
      insertStmt(
        'dry_run_posts',
        ['id', 'content_id', 'platform', 'account_name', 'preview_data', 'created_at'],
        [d.id, d.content_id, d.platform, d.account_name, d.preview_data ? JSON.stringify(d.preview_data) : null, d.created_at]
      )
    );
  }

  for (const q of queueToImport) {
    stmts.push(
      insertStmt(
        'content_generation_queue',
        [
          'id', 'topic_id', 'topic', 'sentiment', 'status', 'priority',
          'attempts', 'max_attempts', 'error_message', 'created_at',
          'started_at', 'completed_at', 'result',
        ],
        [
          q.id, q.topic_id, q.topic, q.sentiment, q.status, q.priority,
          q.attempts, q.max_attempts, q.error_message,
          q.created_at || new Date().toISOString(),
          q.started_at, q.completed_at,
          q.result ? JSON.stringify(q.result) : null,
        ]
      )
    );
  }

  stmts.push('PRAGMA foreign_keys = ON;');

  const tmpSql = path.join('/tmp', `letdown-import-${isRemote ? 'remote' : 'local'}.sql`);
  fs.writeFileSync(tmpSql, stmts.join('\n'));
  console.log(`  Wrote ${stmts.length} SQL statements to ${tmpSql}`);

  execFileSync(
    'wrangler',
    ['d1', 'execute', 'letdown', `--file=${tmpSql}`, targetFlag],
    { stdio: 'inherit', env: { ...process.env, CI: 'true' } }
  );
  fs.unlinkSync(tmpSql);
  console.log(`  D1 import (${targetFlag}) complete!`);
}

if (!skipDb) importDatabase();
if (!skipImages) importImages();
console.log('All imports finished!');

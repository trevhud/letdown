import { getDB } from './cloudflare';

export { getDB };

export interface SourceItem {
  title: string;
  url: string;
  credibility?: string;
}

export interface ScheduleTime {
  hour: number;
  minute: number;
  days_of_week: number[];
}

export interface TrendingTopicRow {
  id: string;
  topic: string;
  source: string;
  source_url: string | null;
  sentiment_bias: 'left' | 'right' | 'neutral' | null;
  sentiment_score: number | null;
  engagement_score: number | null;
  contention_score: number | null;
  contention_type: string | null;
  is_debunked: boolean;
  has_emotional_triggers: boolean;
  has_absolutes: boolean;
  has_us_vs_them: boolean;
  fetched_at: string | null;
  created_at: string | null;
}

export interface GeneratedContentRow {
  id: string;
  topic_id: string | null;
  headline: string;
  slug: string | null;
  image_url: string | null;
  replicate_url: string | null;
  image_source: string | null;
  image_license: string | null;
  image_attribution: string | null;
  image_license_url: string | null;
  person_mentioned: string | null;
  sentiment: 'left' | 'right' | 'neutral';
  explainer_text: string | null;
  manipulation_tactics: string[];
  sources: SourceItem[];
  source_url: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'published';
  reviewed_at: string | null;
  reviewed_by: string | null;
  ai_model: string | null;
  ai_provider: string | null;
  ai_temperature: number | null;
  prompt_variant: string | null;
  created_at: string | null;
}

export interface FacebookPageRow {
  id: string;
  page_id: string;
  page_name: string;
  access_token: string;
  token_expires_at: string | null;
  category: string | null;
  status: string | null;
  posts_count: number | null;
  posts_today: number | null;
  last_post_at: string | null;
  sentiment_bias: 'left' | 'right' | null;
  paired_page_id: string | null;
  cohort?: string | null;
  last_warmup_at?: string | null;
  created_at: string | null;
}

export interface PostRow {
  id: string;
  content_id: string | null;
  platform: string;
  account_id: string | null;
  account_name: string;
  page_id: string | null;
  platform_post_id: string | null;
  post_url: string | null;
  status: string;
  utm_source: string | null;
  utm_account: string | null;
  utm_model: string | null;
  utm_variant: string | null;
  posted_at: string | null;
  created_at: string | null;
}

export interface ClickRow {
  id: string;
  post_id: string | null;
  clicked_at: string | null;
  user_agent: string | null;
  referrer: string | null;
  session_id: string;
  utm_source: string | null;
  utm_account: string | null;
  utm_model: string | null;
  utm_variant: string | null;
  time_on_page: number | null;
  scroll_depth: number | null;
}

export interface DonationRow {
  id: string;
  post_id: string | null;
  amount: number;
  currency: string;
  stripe_session_id: string;
  status: string;
  donor_email: string | null;
  created_at: string | null;
}

export interface AutomationScheduleRow {
  id: string;
  job_name: string;
  enabled: boolean;
  cron_schedule: string | null;
  jitter_enabled: boolean;
  jitter_min_seconds: number | null;
  jitter_max_seconds: number | null;
  batch_size: number | null;
  last_run_at: string | null;
  next_run_at: string | null;
  schedule_times: ScheduleTime[] | null;
  total_runs: number | null;
  updated_at: string | null;
  updated_by: string | null;
}

export interface QueueItemRow {
  id: string;
  topic_id: string | null;
  topic: string;
  sentiment: 'left' | 'right' | 'neutral';
  status: 'pending' | 'processing' | 'completed' | 'failed';
  priority: number;
  attempts: number;
  max_attempts: number;
  error_message: string | null;
  created_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  result: Record<string, unknown> | null;
}

export function parseJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function hydrateContent(
  row: Record<string, unknown> | null
): GeneratedContentRow | null {
  if (!row) return null;
  return {
    ...(row as unknown as GeneratedContentRow),
    manipulation_tactics: parseJson<string[]>(row.manipulation_tactics, []),
    sources: parseJson<SourceItem[]>(row.sources, []),
  };
}

export function hydrateTopic(
  row: Record<string, unknown> | null
): TrendingTopicRow | null {
  if (!row) return null;
  return {
    ...(row as unknown as TrendingTopicRow),
    is_debunked: Boolean(row.is_debunked),
    has_emotional_triggers: Boolean(row.has_emotional_triggers),
    has_absolutes: Boolean(row.has_absolutes),
    has_us_vs_them: Boolean(row.has_us_vs_them),
  };
}

export function hydrateSchedule(
  row: Record<string, unknown> | null
): AutomationScheduleRow | null {
  if (!row) return null;
  return {
    ...(row as unknown as AutomationScheduleRow),
    enabled: Boolean(row.enabled),
    jitter_enabled: Boolean(row.jitter_enabled),
    schedule_times: parseJson<ScheduleTime[] | null>(row.schedule_times, null),
  };
}

export function hydrateQueueItem(
  row: Record<string, unknown> | null
): QueueItemRow | null {
  if (!row) return null;
  return {
    ...(row as unknown as QueueItemRow),
    result: parseJson<Record<string, unknown> | null>(row.result, null),
  };
}

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

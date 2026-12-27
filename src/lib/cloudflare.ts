import { getCloudflareContext } from '@opennextjs/cloudflare';

export interface LetdownEnv {
  AI: Ai;
  DB: D1Database;
  IMAGES: R2Bucket;
  ASSETS?: Fetcher;
  NEXT_PUBLIC_BASE_URL?: string;
  BETTER_AUTH_URL?: string;
  BETTER_AUTH_SECRET?: string;
  CRON_SECRET?: string;
  ANTHROPIC_API_KEY?: string;
  OPENAI_API_KEY?: string;
  GOOGLE_GENERATIVE_AI_API_KEY?: string;
  REPLICATE_API_KEY?: string;
  TAVILY_API_KEY?: string;
  NEWSAPI_KEY?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?: string;
  FACEBOOK_BUSINESS_ID?: string;
  FACEBOOK_APP_ID?: string;
  FACEBOOK_APP_SECRET?: string;
  FACEBOOK_SYSTEM_USER_ID?: string;
  FACEBOOK_APP_SCOPED_ID?: string;
  FACEBOOK_SYSTEM_USER_TOKEN?: string;
}

export async function getEnv(): Promise<LetdownEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env as unknown as LetdownEnv;
}

export async function getAI(): Promise<Ai> {
  const env = await getEnv();
  return env.AI;
}

export async function getDB(): Promise<D1Database> {
  const env = await getEnv();
  return env.DB;
}

export async function getImagesBucket(): Promise<R2Bucket> {
  const env = await getEnv();
  return env.IMAGES;
}

import { getDB, nowIso, parseJson } from '@/lib/db';

export type SocialPlatform = 'bluesky' | 'threads' | 'instagram';

export interface SocialAccount {
  id: string;
  platform: SocialPlatform;
  accountName: string;
  handle: string;
  credentials: Record<string, string>;
  sentimentBias?: 'left' | 'right' | null;
  status: 'active' | 'disabled';
  lastPostAt?: string | null;
}

interface SocialAccountDbRow {
  id: string;
  platform: string;
  account_name: string;
  handle: string;
  credentials: string | Record<string, string> | null;
  sentiment_bias: string | null;
  status: string | null;
  last_post_at: string | null;
}

interface EnvAccountInput {
  id?: string;
  accountName?: string;
  account_name?: string;
  name?: string;
  handle?: string;
  identifier?: string;
  credentials?: Record<string, string>;
  appPassword?: string;
  app_password?: string;
  password?: string;
  userId?: string;
  user_id?: string;
  accessToken?: string;
  access_token?: string;
  sentimentBias?: string | null;
  sentiment_bias?: string | null;
  status?: string;
}

export function slugifyAccountName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'default';
}

function normalizeHandle(handle: string): string {
  return handle.trim().replace(/^@+/, '').toLowerCase();
}

function normalizeSentimentBias(
  value: string | null | undefined
): 'left' | 'right' | null {
  if (value === 'left' || value === 'right') {
    return value;
  }
  return null;
}

function mapDbRowToAccount(
  row: SocialAccountDbRow,
  platform: SocialPlatform
): SocialAccount {
  return {
    id: row.id,
    platform,
    accountName: row.account_name || row.handle,
    handle: row.handle,
    credentials: parseJson<Record<string, string>>(row.credentials, {}),
    sentimentBias: normalizeSentimentBias(row.sentiment_bias),
    status: row.status === 'disabled' ? 'disabled' : 'active',
    lastPostAt: row.last_post_at ?? null,
  };
}

function loadEnvAccounts(platform: SocialPlatform): SocialAccount[] {
  const accounts: SocialAccount[] = [];

  if (platform === 'bluesky') {
    const rawList = process.env.BLUESKY_ACCOUNTS;
    if (rawList) {
      const parsed = parseJson<EnvAccountInput[]>(rawList, []);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || item.status === 'disabled') continue;
          const handle = (item.handle || item.identifier || '').trim();
          const creds: Record<string, string> = { ...(item.credentials || {}) };
          const appPassword =
            creds.appPassword ||
            creds.app_password ||
            creds.password ||
            item.appPassword ||
            item.app_password ||
            item.password;
          if (!handle || !appPassword) continue;
          creds.appPassword = appPassword;

          const accountName = (
            item.accountName ||
            item.account_name ||
            item.name ||
            handle
          ).trim();

          accounts.push({
            id: item.id || `env-bluesky-${slugifyAccountName(handle)}`,
            platform: 'bluesky',
            accountName,
            handle,
            credentials: creds,
            sentimentBias: normalizeSentimentBias(
              item.sentimentBias ?? item.sentiment_bias
            ),
            status: 'active',
            lastPostAt: null,
          });
        }
      }
    }

    const singleHandle = process.env.BLUESKY_HANDLE?.trim();
    const singlePassword = process.env.BLUESKY_APP_PASSWORD?.trim();
    if (singleHandle && singlePassword) {
      const accountName =
        process.env.BLUESKY_ACCOUNT_NAME?.trim() || singleHandle;
      accounts.push({
        id: `env-bluesky-${slugifyAccountName(singleHandle)}`,
        platform: 'bluesky',
        accountName,
        handle: singleHandle,
        credentials: { appPassword: singlePassword },
        sentimentBias: null,
        status: 'active',
        lastPostAt: null,
      });
    }
  } else if (platform === 'threads') {
    const rawList = process.env.THREADS_ACCOUNTS;
    if (rawList) {
      const parsed = parseJson<EnvAccountInput[]>(rawList, []);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || item.status === 'disabled') continue;
          const creds: Record<string, string> = { ...(item.credentials || {}) };
          const userId =
            creds.userId || creds.user_id || item.userId || item.user_id;
          const accessToken =
            creds.accessToken ||
            creds.access_token ||
            item.accessToken ||
            item.access_token;
          if (!userId || !accessToken) continue;
          creds.userId = userId;
          creds.accessToken = accessToken;

          const handle = (item.handle || item.accountName || userId).trim();
          const accountName = (
            item.accountName ||
            item.account_name ||
            item.name ||
            handle
          ).trim();

          accounts.push({
            id: item.id || `env-threads-${slugifyAccountName(userId)}`,
            platform: 'threads',
            accountName,
            handle,
            credentials: creds,
            sentimentBias: normalizeSentimentBias(
              item.sentimentBias ?? item.sentiment_bias
            ),
            status: 'active',
            lastPostAt: null,
          });
        }
      }
    }

    const singleUserId = process.env.THREADS_USER_ID?.trim();
    const singleToken = process.env.THREADS_ACCESS_TOKEN?.trim();
    if (singleUserId && singleToken) {
      const handle =
        process.env.THREADS_HANDLE?.trim() ||
        process.env.THREADS_ACCOUNT_NAME?.trim() ||
        singleUserId;
      const accountName = process.env.THREADS_ACCOUNT_NAME?.trim() || handle;
      accounts.push({
        id: `env-threads-${slugifyAccountName(singleUserId)}`,
        platform: 'threads',
        accountName,
        handle,
        credentials: {
          userId: singleUserId,
          accessToken: singleToken,
        },
        sentimentBias: null,
        status: 'active',
        lastPostAt: null,
      });
    }
  } else if (platform === 'instagram') {
    const rawList = process.env.INSTAGRAM_ACCOUNTS;
    if (rawList) {
      const parsed = parseJson<EnvAccountInput[]>(rawList, []);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || item.status === 'disabled') continue;
          const creds: Record<string, string> = { ...(item.credentials || {}) };
          const userId =
            creds.userId || creds.user_id || item.userId || item.user_id;
          const accessToken =
            creds.accessToken ||
            creds.access_token ||
            item.accessToken ||
            item.access_token;
          if (!userId || !accessToken) continue;
          creds.userId = userId;
          creds.accessToken = accessToken;

          const handle = (item.handle || item.accountName || userId).trim();
          const accountName = (
            item.accountName ||
            item.account_name ||
            item.name ||
            handle
          ).trim();

          accounts.push({
            id: item.id || `env-instagram-${slugifyAccountName(userId)}`,
            platform: 'instagram',
            accountName,
            handle,
            credentials: creds,
            sentimentBias: normalizeSentimentBias(
              item.sentimentBias ?? item.sentiment_bias
            ),
            status: 'active',
            lastPostAt: null,
          });
        }
      }
    }

    const singleUserId = process.env.INSTAGRAM_USER_ID?.trim();
    const singleToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
    if (singleUserId && singleToken) {
      const handle =
        process.env.INSTAGRAM_HANDLE?.trim() ||
        process.env.INSTAGRAM_ACCOUNT_NAME?.trim() ||
        singleUserId;
      const accountName = process.env.INSTAGRAM_ACCOUNT_NAME?.trim() || handle;
      accounts.push({
        id: `env-instagram-${slugifyAccountName(singleUserId)}`,
        platform: 'instagram',
        accountName,
        handle,
        credentials: {
          userId: singleUserId,
          accessToken: singleToken,
        },
        sentimentBias: null,
        status: 'active',
        lastPostAt: null,
      });
    }
  }

  return accounts;
}

export async function getActiveSocialAccounts(
  platform: SocialPlatform
): Promise<SocialAccount[]> {
  const merged: SocialAccount[] = [];
  const seenIds = new Set<string>();
  const seenHandles = new Set<string>();

  const addUnique = (account: SocialAccount) => {
    const normHandle = normalizeHandle(account.handle);
    if (seenIds.has(account.id) || (normHandle && seenHandles.has(normHandle))) {
      return;
    }
    seenIds.add(account.id);
    if (normHandle) {
      seenHandles.add(normHandle);
    }
    merged.push(account);
  };

  try {
    const db = await getDB();
    const result = await db
      .prepare(
        `SELECT * FROM social_accounts
         WHERE platform = ? AND status = 'active'
         ORDER BY last_post_at IS NOT NULL, last_post_at ASC`
      )
      .bind(platform)
      .all<SocialAccountDbRow>();

    for (const row of result.results ?? []) {
      addUnique(mapDbRowToAccount(row, platform));
    }
  } catch (error) {
    console.warn(
      `[SocialAccountsConfig] Could not query social_accounts for ${platform} (table may not be migrated yet):`,
      error instanceof Error ? error.message : error
    );
  }

  for (const envAccount of loadEnvAccounts(platform)) {
    addUnique(envAccount);
  }

  return merged;
}

export async function markSocialAccountPosted(
  accountId: string
): Promise<void> {
  if (!accountId || accountId.startsWith('env-')) {
    return;
  }

  try {
    const db = await getDB();
    await db
      .prepare(
        `UPDATE social_accounts
         SET posts_count = COALESCE(posts_count, 0) + 1,
             last_post_at = ?
         WHERE id = ?`
      )
      .bind(nowIso(), accountId)
      .run();
  } catch (error) {
    console.warn(
      `[SocialAccountsConfig] Failed to update social_accounts for ${accountId}:`,
      error instanceof Error ? error.message : error
    );
  }
}

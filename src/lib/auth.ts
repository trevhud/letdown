import bcrypt from 'bcryptjs';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { headers } from 'next/headers';
import { getEnv, type LetdownEnv } from './cloudflare';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  image?: string | null;
}

export function createAuth(env: LetdownEnv) {
  const baseURL =
    env.BETTER_AUTH_URL ||
    env.NEXT_PUBLIC_BASE_URL ||
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    'http://localhost:3005';

  const secret =
    env.BETTER_AUTH_SECRET ||
    process.env.BETTER_AUTH_SECRET ||
    'dev-only-change-me-in-production-32chars';

  return betterAuth({
    baseURL,
    secret,
    database: env.DB,
    trustedOrigins: [
      'https://letdown.trevhud.workers.dev',
      'https://let-down.org',
      'https://www.let-down.org',
      'http://localhost:3005',
      'http://localhost:8787',
    ],
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      maxPasswordLength: 72,
      password: {
        hash: password => bcrypt.hash(password, 10),
        verify: ({ hash, password }) => bcrypt.compare(password, hash),
      },
    },
    hooks: {
      before: createAuthMiddleware(async ctx => {
        if (ctx.path.startsWith('/sign-up')) {
          throw new APIError('FORBIDDEN', {
            code: 'sign_up_disabled',
            message: 'Account creation is disabled.',
          });
        }
      }),
    },
    plugins: [nextCookies()],
    session: {
      expiresIn: 30 * 24 * 60 * 60, // 30 days
      updateAge: 24 * 60 * 60, // refresh daily
    },
    databaseHooks: {
      user: {
        create: {
          before: async () => {
            throw new APIError('FORBIDDEN', {
              code: 'sign_up_disabled',
              message: 'Account creation is disabled.',
            });
          },
        },
      },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
      database: { generateId: () => crypto.randomUUID() },
    },
    telemetry: { enabled: false },
  });
}

export async function getAuth() {
  const env = await getEnv();
  return createAuth(env);
}

/**
 * Returns the currently authenticated user for Server Components and Route Handlers,
 * or null if unauthenticated.
 */
export async function getSessionUser(
  requestHeaders?: Headers
): Promise<AuthUser | null> {
  try {
    const auth = await getAuth();
    const hdrs = requestHeaders ?? (await headers());
    const session = await auth.api.getSession({ headers: hdrs });
    if (!session?.user) return null;
    return {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      emailVerified: session.user.emailVerified,
      image: session.user.image,
    };
  } catch (error) {
    console.error('[auth] getSessionUser error:', error);
    return null;
  }
}

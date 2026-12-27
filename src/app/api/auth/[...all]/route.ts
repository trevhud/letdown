import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth } from '@/lib/auth';

export async function GET(request: Request) {
  const auth = await getAuth();
  const { GET: handler } = toNextJsHandler(auth);
  return handler(request);
}

export async function POST(request: Request) {
  const auth = await getAuth();
  const { POST: handler } = toNextJsHandler(auth);
  return handler(request);
}

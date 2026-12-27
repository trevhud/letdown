import { getAuth } from '@/lib/auth';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const auth = await getAuth();
  const res = await auth.api.signOut({
    headers: request.headers,
    asResponse: true,
  });

  const redirect = NextResponse.redirect(`${requestUrl.origin}/login`, {
    status: 303,
  });
  const setCookies = res.headers.getSetCookie?.() ?? [];
  for (const cookie of setCookies) {
    redirect.headers.append('set-cookie', cookie);
  }
  if (setCookies.length === 0) {
    const rawCookie = res.headers.get('set-cookie');
    if (rawCookie) redirect.headers.set('set-cookie', rawCookie);
  }
  return redirect;
}

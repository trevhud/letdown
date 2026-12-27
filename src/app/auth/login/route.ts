import { getAuth } from '@/lib/auth';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const formData = await request.formData();
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const password = String(formData.get('password') || '');

  try {
    const auth = await getAuth();
    const res = await auth.api.signInEmail({
      body: { email, password },
      asResponse: true,
    });

    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      return NextResponse.redirect(
        `${requestUrl.origin}/login?error=${encodeURIComponent(data.message || 'Invalid email or password')}`,
        { status: 303 }
      );
    }

    const redirect = NextResponse.redirect(`${requestUrl.origin}/dashboard`, {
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
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Sign in failed';
    return NextResponse.redirect(
      `${requestUrl.origin}/login?error=${encodeURIComponent(msg)}`,
      { status: 303 }
    );
  }
}

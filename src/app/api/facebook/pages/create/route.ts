import { NextResponse } from 'next/server';

/**
 * POST /api/facebook/pages/create
 *
 * Automated Facebook page creation requires a local Chrome instance with
 * Playwright CDP (`npm run create-fb-pages-full`) and cannot run inside
 * Cloudflare Workers.
 */
export async function POST() {
  return NextResponse.json(
    {
      error:
        'Automated Facebook page creation requires local Playwright/Chrome. Run `npm run create-fb-pages-full` locally instead.',
    },
    { status: 503 }
  );
}

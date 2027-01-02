/* eslint-disable @next/next/no-img-element */
import { ImageResponse } from 'next/og';
import { NextRequest, NextResponse } from 'next/server';
import { getDB, hydrateContent } from '@/lib/db';

const IMAGE_FETCH_TIMEOUT_MS = 4000;
const CACHE_CONTROL_HEADER = 'public, max-age=86400, s-maxage=86400';

function resolveImageUrl(imageUrl: string, requestUrl: string): string {
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    return imageUrl;
  }

  let origin = process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org';
  try {
    const parsed = new URL(requestUrl);
    if (parsed.origin && parsed.origin !== 'null') {
      origin = parsed.origin;
    }
  } catch {
    // Fall back to NEXT_PUBLIC_BASE_URL
  }

  const cleanOrigin = origin.replace(/\/$/, '');
  const cleanPath = imageUrl.startsWith('/') ? imageUrl : `/${imageUrl}`;
  return `${cleanOrigin}${cleanPath}`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(buffer).toString('base64');
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchImageAsDataUri(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    IMAGE_FETCH_TIMEOUT_MS
  );

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'image/png,image/jpeg,image/webp,image/*;q=0.8',
      },
    });

    if (!response.ok) {
      return null;
    }

    const rawContentType = response.headers.get('content-type') || '';
    const contentType = rawContentType.split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('image/')) {
      return null;
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === 0) {
      return null;
    }

    const base64 = arrayBufferToBase64(buffer);
    return `data:${contentType};base64,${base64}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

function getHeadlineFontSize(headline: string): number {
  const len = headline.length;
  if (len <= 55) return 68;
  if (len <= 85) return 64;
  if (len <= 115) return 60;
  return 58;
}

function truncateHeadline(headline: string, maxChars = 170): string {
  const cleaned = headline.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) return cleaned;
  const slice = cleaned.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(' ');
  return `${(lastSpace > 80 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  const db = await getDB();
  const row = await db
    .prepare('SELECT * FROM generated_content WHERE slug = ? LIMIT 1')
    .bind(slug)
    .first<Record<string, unknown>>();

  const content = hydrateContent(row);
  if (!content) {
    return NextResponse.json({ error: 'Content not found' }, { status: 404 });
  }

  let backgroundDataUri: string | null = null;
  if (content.image_url) {
    const resolvedUrl = resolveImageUrl(content.image_url, request.url);
    backgroundDataUri = await fetchImageAsDataUri(resolvedUrl);
  }

  const isBreaking = content.prompt_variant === 'breaking_alert';
  const badgeText = isBreaking ? 'BREAKING' : 'TRENDING';
  const badgeBg = isBreaking ? '#dc2626' : '#d97706';

  const headline = truncateHeadline(content.headline);
  const headlineFontSize = getHeadlineFontSize(headline);

  return new ImageResponse(
    (
      <div
        style={{
          position: 'relative',
          width: '1080px',
          height: '1080px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          fontFamily: 'sans-serif',
          background:
            'linear-gradient(135deg, #0f172a 0%, #1e1b4b 48%, #090d16 100%)',
          overflow: 'hidden',
        }}
      >
        {backgroundDataUri ? (
          <img
            src={backgroundDataUri}
            alt=""
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '1080px',
              height: '1080px',
              objectFit: 'cover',
            }}
          />
        ) : null}

        {/* Dark editorial gradient scrim */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '1080px',
            height: '1080px',
            display: 'flex',
            background:
              'linear-gradient(to bottom, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0.55) 45%, rgba(0,0,0,0.92) 100%)',
          }}
        />

        {/* Foreground content */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '64px',
          }}
        >
          {/* Top-left badge */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: badgeBg,
                color: '#ffffff',
                padding: '14px 28px',
                borderRadius: '9999px',
                fontSize: '26px',
                fontWeight: 800,
                letterSpacing: '0.12em',
                boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  width: '12px',
                  height: '12px',
                  borderRadius: '9999px',
                  backgroundColor: '#ffffff',
                  marginRight: '14px',
                }}
              />
              <span>{badgeText}</span>
            </div>
          </div>

          {/* Bottom headline + swipe bar */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              width: '100%',
            }}
          >
            {/* Accent rule */}
            <div
              style={{
                display: 'flex',
                width: '96px',
                height: '8px',
                borderRadius: '4px',
                backgroundColor: badgeBg,
                marginBottom: '28px',
              }}
            />

            {/* Headline */}
            <div
              style={{
                display: 'flex',
                color: '#ffffff',
                fontSize: `${headlineFontSize}px`,
                fontWeight: 900,
                lineHeight: 1.14,
                letterSpacing: '-0.02em',
                textShadow: '0 4px 24px rgba(0,0,0,0.6)',
                marginBottom: '44px',
              }}
            >
              {headline}
            </div>

            {/* Bottom bar */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                paddingTop: '24px',
                borderTop: '1px solid rgba(255,255,255,0.22)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: 'rgba(255,255,255,0.14)',
                  border: '1px solid rgba(255,255,255,0.28)',
                  borderRadius: '9999px',
                  padding: '14px 28px',
                  color: '#f8fafc',
                  fontSize: '26px',
                  fontWeight: 700,
                }}
              >
                <span>Swipe for the full story →</span>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'rgba(255,255,255,0.78)',
                  fontSize: '24px',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                }}
              >
                1 / 2
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1080,
      headers: {
        'Cache-Control': CACHE_CONTROL_HEADER,
      },
    }
  );
}

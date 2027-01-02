import { ImageResponse } from 'next/og';
import { NextRequest, NextResponse } from 'next/server';
import { getDB, hydrateContent } from '@/lib/db';

const CACHE_CONTROL_HEADER = 'public, max-age=86400, s-maxage=86400';

function summarizeExplainer(text: string | null, maxLength = 280): string {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return 'This headline was crafted to show how sensational framing triggers impulsive clicks before we check the facts.';
  }

  if (cleaned.length <= maxLength) {
    return cleaned;
  }

  const candidate = cleaned.slice(0, maxLength + 1);
  // Look for the last clean sentence boundary (. ! ?) before the limit
  let sentenceEnd = -1;
  for (let i = candidate.length - 1; i >= 100; i--) {
    const ch = candidate[i];
    const next = candidate[i + 1];
    if (
      (ch === '.' || ch === '!' || ch === '?') &&
      (next === undefined || next === ' ' || next === '"' || next === "'")
    ) {
      sentenceEnd = i + 1;
      break;
    }
  }

  if (sentenceEnd !== -1) {
    return candidate.slice(0, sentenceEnd).trim();
  }

  const trimmed = cleaned.slice(0, maxLength - 1);
  const lastSpace = trimmed.lastIndexOf(' ');
  const cut = lastSpace > 120 ? trimmed.slice(0, lastSpace) : trimmed;
  return `${cut.replace(/[,;:\-]+$/, '').trim()}…`;
}

function formatTacticBadge(raw: string, maxLength = 46): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLength) {
    return cleaned;
  }

  // If formatted like "Tactic Name: long description...", prefer the concise tactic name
  const colonIdx = cleaned.indexOf(':');
  if (colonIdx >= 3 && colonIdx <= maxLength) {
    return cleaned.slice(0, colonIdx).trim();
  }

  const slice = cleaned.slice(0, maxLength - 1);
  const lastSpace = slice.lastIndexOf(' ');
  return `${(lastSpace > 16 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}

export async function GET(
  _request: NextRequest,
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

  const tactics = (content.manipulation_tactics || [])
    .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    .slice(0, 4)
    .map((t) => formatTacticBadge(t));

  const truthSummary = summarizeExplainer(content.explainer_text, 280);
  const displaySlug =
    slug.length > 38 ? `${slug.slice(0, 35)}…` : slug;

  return new ImageResponse(
    (
      <div
        style={{
          width: '1080px',
          height: '1080px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#0f172a',
          color: '#f8fafc',
          fontFamily: 'sans-serif',
          overflow: 'hidden',
        }}
      >
        {/* Top bold amber/red accent bar */}
        <div
          style={{
            display: 'flex',
            width: '1080px',
            height: '16px',
            background:
              'linear-gradient(90deg, #ef4444 0%, #f97316 50%, #f59e0b 100%)',
          }}
        />

        {/* Main body */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            flex: 1,
            padding: '54px 64px 52px 64px',
          }}
        >
          {/* Header block */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                marginBottom: '20px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  backgroundColor: 'rgba(239, 68, 68, 0.18)',
                  border: '1px solid rgba(239, 68, 68, 0.55)',
                  color: '#fca5a5',
                  padding: '8px 20px',
                  borderRadius: '9999px',
                  fontSize: '20px',
                  fontWeight: 800,
                  letterSpacing: '0.12em',
                }}
              >
                MEDIA LITERACY CHECK
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                fontSize: '58px',
                fontWeight: 900,
                lineHeight: 1.08,
                letterSpacing: '-0.02em',
                color: '#ffffff',
                marginBottom: '18px',
              }}
            >
              STOP. YOU ALMOST FELL FOR IT.
            </div>

            <div
              style={{
                display: 'flex',
                fontSize: '27px',
                fontWeight: 500,
                lineHeight: 1.38,
                color: '#cbd5e1',
              }}
            >
              That headline was AI-generated satire designed to show how social
              media manipulates clicks.
            </div>
          </div>

          {/* Tactics section */}
          {tactics.length > 0 ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                marginTop: '24px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  fontSize: '22px',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: '#fbbf24',
                  marginBottom: '16px',
                }}
              >
                Tactics used:
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                }}
              >
                {tactics.map((tactic, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      backgroundColor: 'rgba(245, 158, 11, 0.14)',
                      border: '1.5px solid rgba(251, 191, 36, 0.45)',
                      color: '#fef3c7',
                      padding: '12px 22px',
                      borderRadius: '9999px',
                      fontSize: '23px',
                      fontWeight: 700,
                      marginRight: '14px',
                      marginBottom: '14px',
                    }}
                  >
                    {tactic}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* What's actually true card */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              backgroundColor: '#1e293b',
              border: '1.5px solid rgba(148, 163, 184, 0.28)',
              borderLeft: '8px solid #38bdf8',
              borderRadius: '20px',
              padding: '30px 34px',
              marginTop: '18px',
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: '22px',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: '#38bdf8',
                marginBottom: '12px',
              }}
            >
              What&apos;s actually true:
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: '27px',
                fontWeight: 500,
                lineHeight: 1.42,
                color: '#f1f5f9',
              }}
            >
              {truthSummary}
            </div>
          </div>

          {/* Footer */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '24px',
              marginTop: '24px',
              borderTop: '1px solid rgba(148, 163, 184, 0.24)',
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: '22px',
                fontWeight: 600,
                color: '#94a3b8',
              }}
            >
              {`Read the full fact-check & sources at let-down.org/${displaySlug}`}
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '24px',
                fontWeight: 700,
                letterSpacing: '0.06em',
                color: '#cbd5e1',
                marginLeft: '20px',
              }}
            >
              2 / 2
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

import { runChatText } from '@/lib/ai-gateway';
import { CONFIG } from '@/config/constants';
import { getDB, nowIso } from '@/lib/db';

export interface WarmupPageInput {
  page_id: string;
  page_name: string;
  access_token: string;
  sentiment_bias?: string | null;
}

export interface WarmupPostResult {
  success: boolean;
  fbPostId?: string;
  message?: string;
  error?: string;
}

const MAX_MESSAGE_LENGTH = 240;

export class WarmupPostService {
  /**
   * Generate and publish a native, link-free engagement warm-up post
   * for a Facebook page in the warmup cohort.
   */
  async postWarmup(page: WarmupPageInput): Promise<WarmupPostResult> {
    try {
      const topicContext = await this.pickRecentTrendingTopic();
      const message = await this.generateWarmupMessage(page, topicContext);

      if (!message) {
        return {
          success: false,
          error: 'Failed to generate a valid warmup message',
        };
      }

      const publishResult = await this.publishToFacebookFeed(
        page.page_id,
        page.access_token,
        message
      );

      if (!publishResult.success || !publishResult.fbPostId) {
        return {
          success: false,
          error: publishResult.error || 'Failed to publish warmup post',
        };
      }

      await this.markPageWarmedUp(page.page_id);

      return {
        success: true,
        fbPostId: publishResult.fbPostId,
        message,
      };
    } catch (error) {
      const err = error as Error;
      console.error(
        `[WarmupPostService] Error posting warmup for ${page.page_name}:`,
        err
      );
      return {
        success: false,
        error: err.message || 'Unknown error posting warmup',
      };
    }
  }

  private async pickRecentTrendingTopic(): Promise<string | null> {
    try {
      const db = await getDB();
      const { results } = await db
        .prepare(
          `SELECT topic
           FROM trending_topics
           WHERE COALESCE(fetched_at, created_at) >= datetime('now', '-48 hours')
           ORDER BY engagement_score DESC, RANDOM()
           LIMIT 5`
        )
        .all<{ topic: string }>();

      if (!results || results.length === 0) {
        return null;
      }

      const chosen = results[Math.floor(Math.random() * results.length)];
      return chosen?.topic?.trim() || null;
    } catch (error) {
      console.warn(
        '[WarmupPostService] Could not fetch trending topic context:',
        error
      );
      return null;
    }
  }

  private async generateWarmupMessage(
    page: WarmupPageInput,
    topicContext: string | null
  ): Promise<string> {
    const system = `You write short, authentic, conversational native Facebook text posts for a media-literacy and news-habits community page.

CRITICAL ETHICAL RULES:
- NEVER invent or fabricate news, claims, quotes, statistics, or events.
- NEVER write a fake headline or clickbait headline.
- NEVER include any URL, link, domain name, or "click here / link in comments" language.
- Keep it genuine, respectful, non-partisan, and focused on real media habits, news literacy, or how people read and react to headlines and current-events coverage.

FORMAT RULES:
- 1 to 3 short sentences, strictly under ${MAX_MESSAGE_LENGTH} characters total.
- End with an open-ended question or quick two-option poll that invites real comments.
- Plain text only: no markdown, no surrounding quotation marks, no hashtags, at most 1 emoji (or none).`;

    const topicLine = topicContext
      ? `Optional current-events context (use ONLY as a loose jumping-off point about media coverage or headline reactions—do NOT make factual claims about it): "${topicContext}"`
      : 'Focus on everyday media habits, fact-checking viral claims, reading past headlines, or noticing how different outlets frame the same story.';

    const prompt = `Write one short native Facebook discussion prompt or quick poll for the page "${page.page_name}".
${topicLine}

Examples of the right vibe (do NOT copy verbatim):
- "Quick poll: When a wild headline pops up in your feed, do you read the full article first, check a second source, or scroll right past?"
- "Honest question: What's one dead giveaway that makes you pause and double-check a viral post before sharing it?"
- "Ever notice how two outlets can cover the exact same story and leave you feeling completely different? What's your go-to way to get the full picture?"

Return ONLY the post text, under ${MAX_MESSAGE_LENGTH} characters. Never include character counts, labels, or meta-commentary.`;

    const { text } = await runChatText({
      system,
      prompt,
      model: CONFIG.AI.activeModel.model,
      temperature: 0.85,
      maxTokens: 150,
    });

    return this.sanitizeMessage(text);
  }

  private sanitizeMessage(raw: string): string {
    let cleaned = raw
      .trim()
      // Strip surrounding single or double quotes if the model wrapped the post
      .replace(/^["'“”]+|["'“”]+$/g, '')
      // Strip trailing character-count annotations like "(87 characters)"
      .replace(/\s*[\(\[]\d+\s*char(?:acter)?s?[\)\]]\s*$/i, '')
      // Strip any accidental URLs
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/\bwww\.\S+/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length > MAX_MESSAGE_LENGTH) {
      const sliced = cleaned.slice(0, MAX_MESSAGE_LENGTH);
      const lastBoundary = Math.max(
        sliced.lastIndexOf('?'),
        sliced.lastIndexOf('.'),
        sliced.lastIndexOf('!')
      );
      if (lastBoundary >= 80) {
        cleaned = sliced.slice(0, lastBoundary + 1).trim();
      } else {
        const lastSpace = sliced.lastIndexOf(' ');
        cleaned = (lastSpace > 0 ? sliced.slice(0, lastSpace) : sliced).trim();
      }
    }

    return cleaned;
  }

  private async publishToFacebookFeed(
    pageId: string,
    accessToken: string,
    message: string
  ): Promise<{ success: boolean; fbPostId?: string; error?: string }> {
    const maxRetries = 2;
    const baseDelay = 1500;
    const apiUrl = `https://graph.facebook.com/v21.0/${pageId}/feed`;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message,
            access_token: accessToken,
          }),
        });

        const data = (await response.json()) as {
          id?: string;
          error?: { is_transient?: boolean; code?: number; message?: string };
        };

        if (!response.ok) {
          console.error('[WarmupPostService] Facebook API error:', data);
          const isTransient =
            data.error?.is_transient === true || data.error?.code === 2;
          if (isTransient && attempt < maxRetries) {
            await new Promise(resolve =>
              setTimeout(resolve, baseDelay * Math.pow(2, attempt))
            );
            continue;
          }
          return {
            success: false,
            error: data.error?.message || `Facebook API error (${response.status})`,
          };
        }

        if (!data.id) {
          return {
            success: false,
            error: 'Facebook API did not return a post ID',
          };
        }

        return { success: true, fbPostId: data.id };
      } catch (error) {
        const err = error as Error;
        if (attempt < maxRetries) {
          await new Promise(resolve =>
            setTimeout(resolve, baseDelay * Math.pow(2, attempt))
          );
          continue;
        }
        return { success: false, error: err.message };
      }
    }

    return { success: false, error: 'Max retries exceeded' };
  }

  private async markPageWarmedUp(pageId: string): Promise<void> {
    try {
      const db = await getDB();
      await db
        .prepare('UPDATE facebook_pages SET last_warmup_at = ? WHERE page_id = ?')
        .bind(nowIso(), pageId)
        .run();
    } catch (error) {
      console.error(
        `[WarmupPostService] Failed to update last_warmup_at for page ${pageId}:`,
        error
      );
    }
  }
}

import { z } from 'zod';
import { injectable } from 'tsyringe';
import { runStructuredJson } from '@/lib/ai-gateway';
import { CONFIG } from '@/config/constants';

// Zod schema for welcome post content
const welcomePostSchema = z.object({
  message: z
    .string()
    .describe(
      'Engaging welcome post message (200-400 chars) with introduction and call-to-action'
    ),
  hashtags: z
    .array(z.string())
    .describe('3-5 relevant hashtags without the # symbol'),
});

export type WelcomePost = z.infer<typeof welcomePostSchema>;

// Zod schema for initial posts
const initialPostsSchema = z.object({
  posts: z
    .array(
      z.object({
        message: z.string().describe('Post message (150-300 chars)'),
        hashtags: z
          .array(z.string())
          .describe('2-3 relevant hashtags without # symbol'),
      })
    )
    .length(3)
    .describe('Exactly 3 varied initial posts'),
});

export type InitialPosts = z.infer<typeof initialPostsSchema>;

@injectable()
export class WelcomePostService {
  /**
   * Generate a welcome post for a new Facebook page
   * @param pageName - Name of the Facebook page
   * @param category - Facebook page category
   * @param about - About section text for context
   * @returns Welcome post content with message and hashtags
   */
  async generateWelcomePost(
    pageName: string,
    category: string,
    about: string
  ): Promise<WelcomePost> {
    const prompt = `Generate a welcome post for a new Facebook page called "${pageName}" in the "${category}" category.

CONTEXT:
About section: "${about}"

This is the FIRST post on the page and will be PINNED to the top. It needs to:
1. Welcome visitors and introduce the page
2. Explain the mission clearly (media literacy education)
3. Establish credibility and trust
4. Include a call-to-action (Like, Follow, or Share)
5. Be engaging but professional

REQUIREMENTS:
- Length: 200-400 characters (must be concise but impactful)
- Tone: Professional, trustworthy, welcoming
- Include the page's mission/purpose
- Encourage engagement (like, follow, share)
- Non-partisan, educational focus
- No clickbait language in the welcome post itself

MESSAGE STRUCTURE:
1. Opening greeting (1-2 sentences)
2. Mission statement (what this page does)
3. Value proposition (why follow?)
4. Call-to-action (like/follow/share)

HASHTAGS:
- 3-5 relevant hashtags
- Focus on: media literacy, fact-checking, critical thinking, news literacy
- Professional, educational hashtags only
- Return WITHOUT the # symbol (we'll add it)

TONE:
- Authoritative but approachable
- Educational, not preachy
- Trustworthy and professional
- Inviting and welcoming

AVOID:
- Overly promotional language
- Political bias or partisan language
- Clickbait phrases
- Excessive emojis or informality`;

    const { object } = await runStructuredJson({
      prompt,
      schema: welcomePostSchema,
      schemaHint: '{ "message": "string", "hashtags": ["string", "string", "string"] }',
      model: CONFIG.AI.activeModel.model,
      temperature: 0.7,
    });

    return object;
  }

  /**
   * Generate 2-3 initial posts for a new Facebook page
   * These posts establish the page's voice and show activity
   *
   * @param pageName - Name of the Facebook page
   * @param category - Facebook page category
   * @param about - About section text for context
   * @returns Array of initial post contents
   */
  async generateInitialPosts(
    pageName: string,
    category: string,
    about: string
  ): Promise<InitialPosts> {
    const prompt = `Generate 3 initial posts for a new Facebook page called "${pageName}" in the "${category}" category.

CONTEXT:
About section: "${about}"

These are the FIRST posts (after the welcome post) on the page. They should:
1. Establish the page's voice and personality
2. Show different content types and approaches
3. Demonstrate value to followers
4. Encourage engagement without being spammy

POST REQUIREMENTS:
- Each post: 150-300 characters
- Varied content types:
  * Post 1: Educational content (media literacy tip or fact-checking insight)
  * Post 2: Engagement question (thoughtful discussion prompt)
  * Post 3: Value statement (why media literacy matters)
- Professional, trustworthy tone
- Each post should stand alone
- Encourage interaction (questions, shares, thoughts)

TONE:
- Educational but conversational
- Authoritative yet approachable
- Non-partisan and balanced
- Thought-provoking without being preachy

HASHTAGS PER POST:
- 2-3 relevant hashtags each
- Vary hashtags between posts
- Professional, educational focus
- Return WITHOUT the # symbol (we'll add it)

AVOID:
- Duplicate content or repetitive phrasing
- Political bias or partisan language
- Clickbait headlines (save those for the educational content later)
- Overly promotional language
- Excessive emojis`;

    const { object } = await runStructuredJson({
      prompt,
      schema: initialPostsSchema,
      schemaHint:
        '{ "posts": [{ "message": "string", "hashtags": ["string", "string"] }] } (exactly 3 posts)',
      model: CONFIG.AI.activeModel.model,
      temperature: 0.8,
    });

    return object;
  }

  /**
   * Format a post with hashtags
   * @param message - The post message
   * @param hashtags - Array of hashtags (without # symbol)
   * @returns Formatted post with hashtags appended
   */
  formatPostWithHashtags(message: string, hashtags: string[]): string {
    const formattedHashtags = hashtags.map(tag => `#${tag}`).join(' ');
    return `${message}\n\n${formattedHashtags}`;
  }
}

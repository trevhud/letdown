import { z } from 'zod';
import { injectable } from 'tsyringe';
import { runStructuredJson } from '@/lib/ai-gateway';
import { CONFIG } from '@/config/constants';

// Zod schema for page idea
const pageIdeaSchema = z.object({
  name: z
    .string()
    .min(3)
    .max(75)
    .describe('Page name - must be unique, professional, trustworthy'),
  category: z
    .enum([
      'Media/News Company',
      'News & Media Website',
      'Community Organization',
      'Public Figure',
      'Political Organization',
    ])
    .describe(
      'Facebook page category - MUST be one of: Media/News Company, News & Media Website, Community Organization, Public Figure, Political Organization'
    ),
  description: z
    .string()
    .max(255)
    .describe('Short description for page creation (155 chars most important)'),
  sentiment_bias: z
    .enum(['left', 'right'])
    .describe('Political sentiment of the page (left or right)'),
});

// Zod schema for page pair (left + right together)
const pagePairSchema = z.object({
  left: pageIdeaSchema,
  right: pageIdeaSchema,
});

export type PageIdea = z.infer<typeof pageIdeaSchema>;
export type PagePair = z.infer<typeof pagePairSchema>;

@injectable()
export class PageIdeaGenerator {
  /**
   * Generate a unique Facebook page idea with specific political sentiment
   * @param existingPageNames - Array of existing page names to avoid duplication
   * @param sentimentBias - Political sentiment ('left' or 'right')
   * @returns Generated page idea with name, category, description, and sentiment
   */
  async generatePageIdea(
    existingPageNames: string[],
    sentimentBias: 'left' | 'right'
  ): Promise<PageIdea> {
    const existingNamesText =
      existingPageNames.length > 0
        ? `\n\nEXISTING PAGES (DO NOT DUPLICATE):\n${existingPageNames.map(n => `- ${n}`).join('\n')}`
        : '\n\nNo existing pages yet.';

    const sentimentGuidelines =
      sentimentBias === 'left'
        ? `
**LEFT-LEANING PAGE GUIDELINES:**
- Use STRONG progressive language with clear political signaling
- Keywords: "Progressive", "Resistance", "Justice", "Democracy", "People's", "Grassroots", "Action", "Change", "Rights"
- Emphasize: accountability for the powerful, social justice, protecting democracy, environmental action
- Tone: Urgent, activist, fighting for the people
- Examples: "The Progressive Voice", "Democracy Defense Network", "People's Truth Media", "Resistance Daily", "Justice Watch Now"
- Sound like: HuffPost, Daily Kos, The Young Turks, MoveOn (but unique names)`
        : `
**RIGHT-LEANING PAGE GUIDELINES:**
- Use STRONG conservative language with clear political signaling
- Keywords: "Patriot", "Freedom", "Liberty", "Truth", "American", "Conservative", "Real", "Uncensored", "Defender"
- Emphasize: traditional values, constitutional rights, exposing mainstream media bias, defending America
- Tone: Bold, uncompromising, standing for truth
- Examples: "The Patriot Post", "Freedom First News", "Real America Report", "Conservative Truth Daily", "Liberty Defender Network"
- Sound like: Breitbart, Daily Wire, Newsmax, The Blaze (but unique names)`;

    const prompt = `Generate a new Facebook page for a media literacy project that uses provocative headlines to educate people about clickbait and fake news.

This page should have a **${sentimentBias.toUpperCase()}-LEANING** tone to appeal to ${sentimentBias}-leaning audiences, while still maintaining educational credibility.

REQUIREMENTS:
- Must be COMPLETELY DIFFERENT from existing pages
- Professional, trustworthy name with ${sentimentBias}-leaning appeal
- Category should be media/news related
- Name should sound like a legitimate news organization${existingNamesText}

${sentimentGuidelines}

Generate:
1. **Name** (3-75 chars):
   - Unique and not similar to existing pages
   - Professional and trustworthy
   - Appeals to ${sentimentBias}-leaning audience
   - Sounds like a real news organization

2. **Category**:
   - MUST be exactly one of these: "Media/News Company", "News & Media Website", "Community Organization", "Public Figure", "Political Organization"
   - Choose the most appropriate for a news/media organization
   - Prefer "Media/News Company" or "News & Media Website"

3. **Description** (max 255 chars, first 155 most important):
   - Professional tone with ${sentimentBias}-leaning appeal
   - Mention truth, facts, or accountability (avoid "media literacy" - too obvious)
   - Should attract ${sentimentBias}-leaning readers concerned about misinformation

4. **Sentiment Bias**: Must be "${sentimentBias}"`;

    const { object } = await runStructuredJson({
      prompt,
      schema: pageIdeaSchema,
      schemaHint:
        '{ "name": "string", "category": "Media/News Company", "description": "string", "sentiment_bias": "left" | "right" }',
      model: CONFIG.AI.activeModel.model,
      temperature: 0.9,
    });

    return object;
  }

  /**
   * Generate a matched pair of left and right pages
   * @param existingPageNames - Array of existing page names to avoid duplication
   * @returns Object with left and right page ideas
   */
  async generatePagePair(existingPageNames: string[]): Promise<PagePair> {
    const existingNamesText =
      existingPageNames.length > 0
        ? `\n\nEXISTING PAGES (DO NOT DUPLICATE):\n${existingPageNames.map(n => `- ${n}`).join('\n')}`
        : '\n\nNo existing pages yet.';

    const prompt = `Generate a MATCHED PAIR of Facebook pages for a media literacy project - one left-leaning and one right-leaning.

CRITICAL: These names must be CLEARLY PARTISAN enough that people immediately recognize the political leaning. Use STRONG political signaling language.

REQUIREMENTS:
- Both pages must be COMPLETELY DIFFERENT from existing pages
- Names should sound like actual partisan news sites people would recognize
- Each should strongly appeal to its target audience with unmistakable political language
- Professional but CLEARLY partisan
- Category should be media/news related${existingNamesText}

Generate TWO pages:

**LEFT PAGE - MUST use STRONG progressive/liberal signaling:**
- Keywords: "Progressive", "Resistance", "Justice", "Democracy", "People's", "Grassroots", "Action", "Change", "Rights"
- Emphasize: fighting for justice, defending democracy, holding power accountable
- Tone: Activist, urgent, people-powered
- Examples: "The Progressive Voice", "Democracy Defense Network", "People's Truth Media", "Resistance Daily", "Justice Watch Now"
- Should sound like: HuffPost, Daily Kos, MoveOn, The Young Turks (but unique)

**RIGHT PAGE - MUST use STRONG conservative/patriotic signaling:**
- Keywords: "Patriot", "Freedom", "Liberty", "Truth", "American", "Conservative", "Real", "Uncensored", "Defender", "First"
- Emphasize: defending freedom, exposing liberal bias, protecting America, traditional values
- Tone: Bold, uncompromising, truth-telling
- Examples: "The Patriot Post", "Freedom First News", "Real America Report", "Conservative Truth Daily", "Liberty Defender Network"
- Should sound like: Breitbart, Daily Wire, Newsmax, The Blaze (but unique)

For EACH page, provide:
1. **Name** (3-75 chars): CLEARLY PARTISAN, professional, immediately recognizable political lean
2. **Category**: MUST be exactly one of these: "Media/News Company", "News & Media Website", "Community Organization", "Public Figure", "Political Organization"
3. **Description** (max 255 chars): Reinforces partisan identity, appeals to base
4. **Sentiment Bias**: "left" or "right"`;

    const { object } = await runStructuredJson({
      prompt,
      schema: pagePairSchema,
      schemaHint:
        '{ "left": { "name": "string", "category": "Media/News Company", "description": "string", "sentiment_bias": "left" }, "right": { "name": "string", "category": "Media/News Company", "description": "string", "sentiment_bias": "right" } }',
      model: CONFIG.AI.activeModel.model,
      temperature: 0.9,
    });

    return object;
  }
}

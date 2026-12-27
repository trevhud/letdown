import { z } from 'zod';
import { injectable } from 'tsyringe';
import { runStructuredJson } from '@/lib/ai-gateway';
import { CONFIG } from '@/config/constants';

// Zod schema for Facebook page metadata
const pageMetadataSchema = z.object({
  bio: z
    .string()
    .max(100)
    .describe('Compelling bio (max 100 chars) - appears below page name'),
  about: z
    .string()
    .max(500)
    .describe(
      'About section (STRICT MAXIMUM 300 characters) - longer description of mission'
    ),
  description: z
    .string()
    .max(255)
    .describe(
      'Business description (max 255 chars) - first 155 chars are critical'
    ),
});

export type PageMetadata = z.infer<typeof pageMetadataSchema>;

@injectable()
export class PageMetadataService {
  /**
   * Generate metadata for a Facebook page
   * @param pageName - Name of the Facebook page
   * @param category - Facebook page category
   * @param pageSlug - URL-safe slug for the page (used in website URL)
   * @returns Generated metadata with bio, about, description, contact info
   */
  async generateMetadata(
    pageName: string,
    category: string,
    pageSlug: string
  ): Promise<PageMetadata> {
    const prompt = `Generate metadata for a Facebook page called "${pageName}" in the "${category}" category.

CONTEXT: This is part of a media literacy project that uses provocative headlines to educate people about clickbait and fake news. The page should appear professional and trustworthy while serving this educational mission.

Generate:

1. **Bio** (max 100 chars):
   - Appears directly below page name
   - Must be compelling and professional
   - Should convey trustworthiness and authority
   - Example: "Investigating viral stories and separating fact from fiction since 2025"

2. **About Section** (STRICT MAXIMUM 300 characters total):
   - CRITICAL: Count every character including spaces and punctuation
   - Must be under 300 characters
   - Longer description of mission
   - Explain the educational purpose
   - Emphasize media literacy, critical thinking, and fact-checking
   - Should feel legitimate and educational, not clickbaity

3. **Description** (max 255 chars, first 155 chars critical):
   - Pack the most important info in the first 155 chars (preview length)
   - Professional, trustworthy tone
   - Mention fact-checking and media literacy focus

TONE REQUIREMENTS:
- Professional and trustworthy
- Educational, not preachy
- Non-partisan (avoid political language)
- Focus on critical thinking and media literacy
- No superlatives or hype language
- Academic/journalistic tone

AVOID:
- Political bias language
- Clickbait phrasing in the metadata itself
- Claims that can't be verified
- Buzzwords like "truth bombs" or "wake up"
- Anything that sounds fake or scammy`;

    const { object } = await runStructuredJson({
      prompt,
      schema: pageMetadataSchema,
      schemaHint:
        '{ "bio": "string (<=100 chars)", "about": "string (<=300 chars)", "description": "string (<=255 chars)" }',
      model: CONFIG.AI.activeModel.model,
      temperature: 0.7,
    });

    return object;
  }

  /**
   * Generate business hours for a page
   * Digital-only organizations can be "always open"
   * @returns Business hours object for Graph API
   */
  generateBusinessHours() {
    // For digital media organizations, mark as always open
    return {
      mon_1_open: '00:00',
      mon_1_close: '24:00',
      tue_1_open: '00:00',
      tue_1_close: '24:00',
      wed_1_open: '00:00',
      wed_1_close: '24:00',
      thu_1_open: '00:00',
      thu_1_close: '24:00',
      fri_1_open: '00:00',
      fri_1_close: '24:00',
      sat_1_open: '00:00',
      sat_1_close: '24:00',
      sun_1_open: '00:00',
      sun_1_close: '24:00',
    };
  }
}

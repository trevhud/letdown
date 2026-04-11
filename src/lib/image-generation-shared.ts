/**
 * Shared image generation utilities
 * Works in both Node.js (NextJS) and Deno (Edge Functions)
 */

// Note: Import Replicate dynamically in consuming code
// In Node: import Replicate from 'replicate';
// In Deno: import Replicate from 'npm:replicate@0.30.2';

export interface ReplicateImageOptions {
  model?: string;
  outputFormat?: 'webp' | 'jpg' | 'png';
  aspectRatio?: '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
  numOutputs?: number;
}

export const DEFAULT_REPLICATE_MODEL = 'black-forest-labs/flux-schnell';
export const DEFAULT_IMAGE_FORMAT = 'webp';

// Minimal interface for Replicate SDK
interface ReplicateClient {
  run: (
    identifier: `${string}/${string}` | `${string}/${string}:${string}`,
    options: {
      input: Record<string, unknown>;
    }
  ) => Promise<unknown>;
}

/**
 * Generate an image using Replicate SDK
 * Single source of truth for Replicate image generation
 * Works in both Node.js and Deno
 */
export async function generateWithReplicateSDK(
  replicate: ReplicateClient,
  prompt: string,
  options?: ReplicateImageOptions
): Promise<string> {
  const model = options?.model || DEFAULT_REPLICATE_MODEL;
  const outputFormat = options?.outputFormat || DEFAULT_IMAGE_FORMAT;
  const aspectRatio = options?.aspectRatio;
  const numOutputs = options?.numOutputs || 1;

  console.log('[Replicate] Starting image generation with SDK...');
  console.log('[Replicate] Model:', model);
  console.log('[Replicate] Format:', outputFormat);
  console.log('[Replicate] Aspect ratio:', aspectRatio);

  const output = await replicate.run(model as `${string}/${string}`, {
    input: {
      prompt,
      num_outputs: numOutputs,
      output_format: outputFormat,
      ...(aspectRatio && { aspect_ratio: aspectRatio }),
    },
  });

  console.log('[Replicate] Raw output type:', typeof output);
  console.log(
    '[Replicate] Raw output:',
    JSON.stringify(output).substring(0, 200)
  );

  // Extract URL from output (SDK returns array of URLs)
  if (Array.isArray(output) && output.length > 0) {
    const url = output[0];
    if (typeof url === 'string' && url.startsWith('http')) {
      console.log('[Replicate] ✓ Successfully generated image URL');
      return url;
    }
  }

  throw new Error(
    `Unexpected Replicate output format. Expected array with URL string, got: ${JSON.stringify(output)}`
  );
}

/**
 * Generate an image using Replicate API
 * Works in both Node.js and Deno (uses fetch API)
 */
export async function generateWithReplicate(
  prompt: string,
  apiKey: string,
  options?: ReplicateImageOptions
): Promise<string> {
  const model = options?.model || DEFAULT_REPLICATE_MODEL;
  const outputFormat = options?.outputFormat || DEFAULT_IMAGE_FORMAT;

  // Start prediction
  const createResponse = await fetch(
    'https://api.replicate.com/v1/predictions',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        version: getModelVersion(model),
        input: {
          prompt,
          num_outputs: options?.numOutputs || 1,
          output_format: outputFormat,
          ...(options?.aspectRatio && { aspect_ratio: options.aspectRatio }),
        },
      }),
    }
  );

  if (!createResponse.ok) {
    throw new Error(
      `Replicate API error: ${createResponse.status} ${await createResponse.text()}`
    );
  }

  const prediction = await createResponse.json();

  // Poll for completion (max 60 seconds, 2s intervals)
  for (let i = 0; i < 30; i++) {
    await sleep(2000);

    const statusResponse = await fetch(
      `https://api.replicate.com/v1/predictions/${prediction.id}`,
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      }
    );

    if (!statusResponse.ok) {
      throw new Error(
        `Replicate status check failed: ${statusResponse.status}`
      );
    }

    const status = await statusResponse.json();

    if (status.status === 'succeeded') {
      if (Array.isArray(status.output) && status.output.length > 0) {
        return status.output[0];
      }
      throw new Error('Replicate succeeded but returned no output');
    } else if (status.status === 'failed') {
      throw new Error(
        `Replicate generation failed: ${status.error || 'Unknown error'}`
      );
    }
    // Still processing, continue polling
  }

  throw new Error('Replicate image generation timed out after 60 seconds');
}

/**
 * Get model version hash for Replicate
 */
function getModelVersion(model: string): string {
  const versions: Record<string, string> = {
    'black-forest-labs/flux-schnell':
      'f60abf0bb42ff69d5c6b4d70ba15aa4fd9030de97e6d49b913e8c04e41f43b70',
    // Add other model versions as needed
  };

  return versions[model] || versions[DEFAULT_REPLICATE_MODEL];
}

/**
 * Cross-platform sleep function
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Build prompt for Facebook profile picture (720x720, square, logo-style)
 */
export function buildProfilePicturePrompt(
  pageName: string,
  category: string
): string {
  return `Professional logo for "${pageName}", a ${category}.

REQUIREMENTS:
- Square format, centered composition (will display as circle on Facebook)
- Clean, modern design suitable for social media profile picture
- Minimalist, high contrast, recognizable at small sizes
- Non-partisan, trustworthy, professional aesthetic
- Style: Simple iconography, bold shapes, limited color palette
- Think: News organization logo, educational institution branding
- NO text in the image (Facebook profile pictures are small)

STYLE:
- Geometric shapes or abstract symbols
- 2-3 colors maximum
- High contrast (dark on light or light on dark)
- Professional, authoritative feel
- Examples: Shield icon, book symbol, checkmark badge, newspaper icon

AVOID:
- Political symbols or partisan imagery
- Complex details that won't be visible when small
- Text or words
- Photorealistic images (logos work better)
- Busy or cluttered designs`;
}

/**
 * Build prompt for Facebook cover photo (820x360, 16:9 ratio)
 */
export function buildCoverPhotoPrompt(
  pageName: string,
  category: string
): string {
  return `Professional Facebook cover photo for "${pageName}", a ${category}.

REQUIREMENTS:
- Wide landscape banner, 16:9 aspect ratio (820x360px optimal)
- Clean, modern design for professional page
- Safe margins for mobile (keep critical content in center 820x360px area)
- Left portion will be partially covered by profile picture
- Non-partisan, trustworthy, professional aesthetic

COMPOSITION:
- Wide panoramic scene or abstract background
- Cohesive with profile picture style
- Important elements on the right side (left is covered by profile pic)
- Professional color scheme

THEMES:
- News/media: Newspaper layouts, newsroom, typography backgrounds
- Community: People collaborating, community gatherings (diverse, inclusive)
- Education: Libraries, books, learning environments
- Abstract: Geometric patterns, clean gradients, minimal designs

STYLE:
- Professional photography or clean graphic design
- Balanced composition
- Not too busy or distracting
- Trustworthy, authoritative feel

AVOID:
- Political symbols or partisan imagery
- Text overlays (we'll add those separately if needed)
- Faces of specific people (use diverse groups if showing people)
- Controversial imagery`;
}

/**
 * Build prompt for Facebook featured photo
 */
export function buildFeaturedPhotoPrompt(
  pageName: string,
  category: string,
  themeIndex: number = 0
): string {
  const themes = [
    'fact-checking process with magnifying glass and documents',
    'diverse people reading news together in thoughtful discussion',
    'investigative journalism with research and verification',
    'media literacy classroom or workshop setting',
    'stack of newspapers and digital devices showing news',
  ];

  const theme = themes[themeIndex % themes.length];

  return `Professional photo for "${pageName}", a ${category}.

Theme: ${theme}

REQUIREMENTS:
- High-quality professional photography
- Trustworthy, educational aesthetic
- Non-partisan, inclusive imagery
- Could be used in educational or news context

STYLE:
- Clean, well-lit photography
- Professional composition
- Diverse representation if showing people
- Authentic, not stock-photo-feeling

AVOID:
- Political bias or partisan imagery
- Overly staged or fake-looking scenes
- Controversial or divisive content`;
}

/**
 * Build sensationalist clickbait image prompt
 */
export function buildClickbaitImagePrompt(
  headline: string,
  sentiment: 'left' | 'right' | 'neutral',
  manipulationTactics?: string[]
): string {
  const tacticContext =
    manipulationTactics && manipulationTactics.length > 0
      ? `\n\nManipulation tactics this headline uses:\n${manipulationTactics.map(t => `- ${t}`).join('\n')}`
      : '';

  return `Given this provocative headline: "${headline}"
Political perspective: ${sentiment}-leaning${tacticContext}

Create an image prompt for a DRAMATIC, SENSATIONALIST image that looks like clickbait fake news.

Requirements:
- Emotional, urgent visuals (worried faces, dramatic gestures, chaos)
- Inflammatory imagery (crowds, protests, conflict)
- Dark/dramatic lighting, red tones, crisis aesthetics
- Make viewers FEEL something immediately
- Match the ${sentiment}-leaning perspective and emotional manipulation tactics

Return ONLY the image generation prompt, nothing else.`;
}

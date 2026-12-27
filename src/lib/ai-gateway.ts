import { z } from 'zod';
import { getAI } from './cloudflare';

export const AI_GATEWAY_ID = 'default';

export const AI_MODELS = {
  /** Primary creative model for absurd clickbait headlines, explainers, and page copy */
  creative: 'xai/grok-4.20-0309-non-reasoning',
  /** Ultra-cheap fallback text model hosted on Workers AI */
  fallbackText: '@cf/deepseek-ai/deepseek-v4.1-flash-1214',
  /** Cloudflare decision model for all classification, scoring, and judgment calls */
  decision: '@cf/cloudflare/clef-2',
  /** Black Forest Labs FLUX.2 Klein 9B hosted on Workers AI */
  image: '@cf/black-forest-labs/flux-2-klein-9b',
} as const;

export type ClefQuestion =
  | {
      type: 'noul';
      instructions: string;
    }
  | {
      type: 'choice';
      instructions: string;
      criteria: Record<string, string>;
    }
  | {
      type: 'score';
      instructions: string;
      criteria: string[];
    };

export interface ClefNoulAnswer {
  noul: number;
}

export interface ClefChoiceAnswer {
  choice: string;
  probabilities?: Record<string, number>;
  confidence?: number;
}

export interface ClefScoreAnswer {
  score: number;
  probabilities?: number[];
  confidence?: number;
}

export type ClefAnswer = ClefNoulAnswer | ClefChoiceAnswer | ClefScoreAnswer;

export interface ClefResponse {
  answers: Record<string, ClefAnswer>;
}

/**
 * Run a decision / classification / scoring pass with Cloudflare Clef 2.
 */
export async function runClefDecision(params: {
  state: string;
  questions: Record<string, ClefQuestion>;
}): Promise<ClefResponse> {
  const ai = await getAI();
  const response = (await ai.run(
    AI_MODELS.decision as never,
    {
      model: 'clef-2',
      state: params.state,
      questions: params.questions,
    } as never,
    { gateway: { id: AI_GATEWAY_ID } }
  )) as unknown as ClefResponse;

  if (!response?.answers) {
    throw new Error('Clef 2 returned an empty answers object');
  }
  return response;
}

function extractChatText(raw: unknown): string {
  if (typeof raw === 'string') return raw;
  const obj = raw as {
    choices?: Array<{ message?: { content?: string } }>;
    response?: string;
    content?: Array<{ type?: string; text?: string }>;
  };

  if (obj?.choices?.[0]?.message?.content) {
    return obj.choices[0].message.content;
  }
  if (typeof obj?.response === 'string') {
    return obj.response;
  }
  if (Array.isArray(obj?.content)) {
    return obj.content
      .map(b => (b.type === 'text' ? b.text || '' : ''))
      .join('');
  }
  throw new Error(
    `Unexpected AI Gateway response shape: ${JSON.stringify(raw).slice(0, 300)}`
  );
}

/**
 * Run a text generation call through Cloudflare AI Gateway (Grok 4.20 by default,
 * with automatic fallback to DeepSeek V4.1 Flash on Workers AI).
 */
export async function runChatText(params: {
  prompt: string;
  system?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}): Promise<{ text: string; model: string }> {
  const ai = await getAI();
  const primaryModel = params.model || AI_MODELS.creative;
  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (params.system) {
    messages.push({ role: 'system', content: params.system });
  }
  messages.push({ role: 'user', content: params.prompt });

  const invoke = async (model: string) => {
    const payload: Record<string, unknown> = {
      messages,
      temperature: params.temperature ?? 0.8,
      max_tokens: params.maxTokens ?? 2000,
    };
    if (params.jsonMode) {
      payload.response_format = { type: 'json_object' };
    }
    if (model.includes('deepseek')) {
      payload.reasoning_effort = 'none';
    }
    const raw = await ai.run(model as never, payload as never, {
      gateway: { id: AI_GATEWAY_ID },
    });
    return extractChatText(raw).trim();
  };

  try {
    const text = await invoke(primaryModel);
    return { text, model: primaryModel };
  } catch (err) {
    if (primaryModel === AI_MODELS.fallbackText) throw err;
    console.warn(
      `[AI Gateway] ${primaryModel} failed (${err instanceof Error ? err.message : String(err)}), falling back to ${AI_MODELS.fallbackText}`
    );
    const text = await invoke(AI_MODELS.fallbackText);
    return { text, model: AI_MODELS.fallbackText };
  }
}

function stripJsonFences(raw: string): string {
  let text = raw.trim();
  if (text.startsWith('```json')) {
    text = text.replace(/^```json\s*/i, '').replace(/\s*```$/, '');
  } else if (text.startsWith('```')) {
    text = text.replace(/^```\s*/, '').replace(/\s*```$/, '');
  }
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    text = text.slice(firstBrace, lastBrace + 1);
  }
  return text.trim();
}

/**
 * Run a structured JSON generation call through Cloudflare AI Gateway and
 * validate the result with Zod.
 */
export async function runStructuredJson<T extends z.ZodTypeAny>(params: {
  prompt: string;
  system?: string;
  schema: T;
  schemaHint?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<{ object: z.infer<T>; model: string }> {
  const jsonSystem = [
    params.system || '',
    'You MUST respond with valid JSON ONLY — no markdown fences, no commentary outside the JSON object.',
    params.schemaHint ? `Required JSON structure:\n${params.schemaHint}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const { text, model } = await runChatText({
    prompt: params.prompt,
    system: jsonSystem,
    model: params.model,
    temperature: params.temperature,
    maxTokens: params.maxTokens ?? 2500,
    jsonMode: true,
  });

  const cleaned = stripJsonFences(text);
  const parsed = JSON.parse(cleaned);
  const validated = params.schema.parse(parsed);
  return { object: validated, model };
}

/**
 * Generate an image with Workers AI FLUX.2 Klein 9B and return a data URI
 * (data:image/jpeg;base64,...) ready to store in R2.
 */
export async function runFluxImage(params: {
  prompt: string;
  width?: number;
  height?: number;
}): Promise<string> {
  const ai = await getAI();
  const form = new FormData();
  form.append('prompt', params.prompt);
  form.append('width', String(params.width ?? 1024));
  form.append('height', String(params.height ?? 576));

  const formResponse = new Response(form);
  const contentType = formResponse.headers.get('content-type')!;

  // AI Gateway does not support ReadableStream multipart bodies yet, so call
  // Workers AI directly (still billed to Cloudflare Workers AI / account credits).
  const result = (await ai.run(AI_MODELS.image as never, {
    multipart: {
      body: formResponse.body,
      contentType,
    },
  } as never)) as unknown as { image?: string };

  if (!result?.image) {
    throw new Error('FLUX.2 Klein 9B returned no image data');
  }

  return `data:image/jpeg;base64,${result.image}`;
}

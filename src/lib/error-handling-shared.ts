/**
 * Shared error handling utilities
 * Works in both Node.js (NextJS) and Deno (Edge Functions)
 */

/**
 * Standard error messages used across the application
 */
export const ErrorMessages = {
  // Search & Source errors
  SEARCH_FAILED: 'Web search failed to return results',
  SEARCH_NO_RESULTS: 'Web search completed but found no relevant sources',
  SEARCH_TIMEOUT: 'Web search timed out',
  SEARCH_API_ERROR: 'Web search API returned an error',

  // AI Generation errors
  AI_GENERATION_FAILED: 'AI content generation failed',
  AI_PARSE_ERROR: 'Failed to parse AI response as valid JSON',
  AI_HALLUCINATION:
    'AI generated invalid source URLs that were not in search results',
  AI_VALIDATION_FAILED: 'AI generated content failed validation',
  AI_TIMEOUT: 'AI generation timed out',

  // Image Generation errors
  IMAGE_GENERATION_FAILED: 'Image generation failed',
  IMAGE_UPLOAD_FAILED: 'Failed to upload image to storage',
  IMAGE_DOWNLOAD_FAILED: 'Failed to download generated image',
  IMAGE_TIMEOUT: 'Image generation timed out',

  // Content Validation errors
  VALIDATION_HEADLINE_TOO_LONG: 'Headline exceeds maximum word count',
  VALIDATION_SLUG_INVALID: 'Slug is not URL-safe',
  VALIDATION_NO_SOURCES: 'No sources provided',
  VALIDATION_INVALID_URLS: 'Invalid source URLs detected',

  // Queue Processing errors
  QUEUE_ITEM_NOT_FOUND: 'Queue item not found',
  QUEUE_PROCESSING_FAILED: 'Failed to process queue item',
  QUEUE_MAX_ATTEMPTS: 'Queue item exceeded maximum retry attempts',

  // Database errors
  DB_INSERT_FAILED: 'Failed to insert content into database',
  DB_UPDATE_FAILED: 'Failed to update database record',
  DB_QUERY_FAILED: 'Database query failed',

  // Configuration errors
  CONFIG_MISSING_API_KEY: 'Required API key not configured',
  CONFIG_INVALID: 'Invalid configuration',
} as const;

/**
 * Error categories for logging and monitoring
 */
export enum ErrorCategory {
  SEARCH = 'search',
  AI = 'ai',
  IMAGE = 'image',
  VALIDATION = 'validation',
  QUEUE = 'queue',
  DATABASE = 'database',
  CONFIG = 'config',
  UNKNOWN = 'unknown',
}

/**
 * Processing stage names
 */
export enum ProcessingStage {
  SEARCH = 'search',
  AI_GENERATION = 'ai_generation',
  IMAGE_GENERATION = 'image_generation',
  IMAGE_STORAGE = 'image_storage',
  VALIDATION = 'validation',
  DATABASE_SAVE = 'database_save',
  QUEUE_UPDATE = 'queue_update',
}

/**
 * Structured error with category and context
 */
export class ProcessingError extends Error {
  constructor(
    message: string,
    public category: ErrorCategory,
    public stage: ProcessingStage,
    public originalError?: Error,
    public context?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ProcessingError';
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      category: this.category,
      stage: this.stage,
      originalError: this.originalError?.message,
      context: this.context,
    };
  }
}

/**
 * Format error for logging with stage context
 */
export function formatProcessingError(
  stage: ProcessingStage,
  error: Error,
  context?: Record<string, unknown>
): string {
  const contextStr = context ? ` | Context: ${JSON.stringify(context)}` : '';
  return `[${stage.toUpperCase()}] ${error.message}${contextStr}`;
}

/**
 * Determine error category from error message/type
 */
export function categorizeError(error: Error): ErrorCategory {
  const message = error.message.toLowerCase();

  if (
    message.includes('search') ||
    message.includes('tavily') ||
    message.includes('anthropic')
  ) {
    return ErrorCategory.SEARCH;
  }
  if (
    message.includes('ai') ||
    message.includes('generation') ||
    message.includes('parse')
  ) {
    return ErrorCategory.AI;
  }
  if (message.includes('image') || message.includes('replicate')) {
    return ErrorCategory.IMAGE;
  }
  if (message.includes('validation') || message.includes('invalid')) {
    return ErrorCategory.VALIDATION;
  }
  if (message.includes('queue')) {
    return ErrorCategory.QUEUE;
  }
  if (
    message.includes('database') ||
    message.includes('supabase') ||
    message.includes('insert')
  ) {
    return ErrorCategory.DATABASE;
  }
  if (
    message.includes('config') ||
    message.includes('api key') ||
    message.includes('environment')
  ) {
    return ErrorCategory.CONFIG;
  }

  return ErrorCategory.UNKNOWN;
}

/**
 * Check if error is retryable
 */
export function isRetryableError(error: Error): boolean {
  const message = error.message.toLowerCase();

  // Retryable: timeouts, rate limits, temporary API errors
  if (
    message.includes('timeout') ||
    message.includes('rate limit') ||
    message.includes('503') ||
    message.includes('429') ||
    message.includes('network')
  ) {
    return true;
  }

  // Non-retryable: validation errors, bad config, hallucinations
  if (
    message.includes('validation') ||
    message.includes('invalid') ||
    message.includes('hallucination') ||
    message.includes('not configured') ||
    message.includes('api key')
  ) {
    return false;
  }

  // Default: retry once
  return true;
}

/**
 * Create a detailed error message with context
 */
export function createDetailedError(
  baseMessage: string,
  stage: ProcessingStage,
  details?: {
    topic?: string;
    queueItemId?: string;
    attemptNumber?: number;
    error?: Error;
  }
): string {
  let message = `[${stage.toUpperCase()}] ${baseMessage}`;

  if (details?.topic) {
    message += ` | Topic: "${details.topic}"`;
  }
  if (details?.queueItemId) {
    message += ` | Queue Item: ${details.queueItemId}`;
  }
  if (details?.attemptNumber) {
    message += ` | Attempt: ${details.attemptNumber}`;
  }
  if (details?.error) {
    message += ` | Error: ${details.error.message}`;
  }

  return message;
}

/**
 * Log error with structured context
 */
export function logError(
  stage: ProcessingStage,
  error: Error,
  context?: Record<string, unknown>
): void {
  const category = categorizeError(error);
  const retryable = isRetryableError(error);

  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      stage,
      category,
      retryable,
      message: error.message,
      stack: error.stack,
      context,
    })
  );
}

/**
 * Create user-friendly error message (for API responses)
 */
export function getUserFriendlyMessage(error: Error): string {
  const message = error.message.toLowerCase();

  if (message.includes('timeout')) {
    return 'The operation took too long and was cancelled. Please try again.';
  }
  if (message.includes('rate limit')) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (message.includes('api key') || message.includes('not configured')) {
    return 'Service configuration error. Please contact support.';
  }
  if (message.includes('validation')) {
    return 'The generated content did not meet quality requirements. Please try again.';
  }
  if (message.includes('hallucination')) {
    return 'The AI generated invalid information. Please try again.';
  }

  // Default fallback
  return 'An unexpected error occurred. Please try again.';
}

/**
 * Wrap async function with error handling
 */
export async function withErrorHandling<T>(
  stage: ProcessingStage,
  fn: () => Promise<T>,
  context?: Record<string, unknown>
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    logError(stage, err, context);
    throw new ProcessingError(
      err.message,
      categorizeError(err),
      stage,
      err,
      context
    );
  }
}

/**
 * Retry function with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxAttempts: number = 3,
  initialDelayMs: number = 1000
): Promise<T> {
  let lastError: Error;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt === maxAttempts || !isRetryableError(lastError)) {
        throw lastError;
      }

      const delayMs = initialDelayMs * Math.pow(2, attempt - 1);
      console.warn(
        `Attempt ${attempt} failed, retrying in ${delayMs}ms:`,
        lastError.message
      );
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }

  throw lastError!;
}

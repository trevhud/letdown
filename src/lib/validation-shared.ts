/**
 * Shared validation utilities
 * Works in both Node.js (NextJS) and Deno (Edge Functions)
 */

import type { GeneratedContent, Source } from './content-generation-shared';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validate generated content meets all requirements
 */
export function validateGeneratedContent(
  content: GeneratedContent
): ValidationResult {
  const errors: string[] = [];

  // Validate headline
  if (!content.headline || content.headline.trim().length === 0) {
    errors.push('Headline is required');
  } else if (!validateHeadlineLength(content.headline, 15)) {
    errors.push('Headline exceeds 15 words');
  }

  // Validate slug
  if (!content.slug || content.slug.trim().length === 0) {
    errors.push('Slug is required');
  } else if (!validateSlug(content.slug)) {
    errors.push(
      'Slug is not URL-safe (use lowercase letters, numbers, hyphens only)'
    );
  }

  // Validate explainer text
  if (!content.explainer_text || content.explainer_text.trim().length === 0) {
    errors.push('Explainer text is required');
  } else if (content.explainer_text.trim().length < 100) {
    errors.push('Explainer text is too short (minimum 100 characters)');
  } else if (content.explainer_text.trim().length > 4000) {
    errors.push('Explainer text is too long (maximum 4000 characters)');
  }

  // Validate manipulation tactics
  if (
    !content.manipulation_tactics ||
    content.manipulation_tactics.length === 0
  ) {
    errors.push('At least one manipulation tactic is required');
  } else if (content.manipulation_tactics.length > 10) {
    errors.push('Too many manipulation tactics (maximum 10)');
  }

  // Validate sources
  if (!content.sources || content.sources.length === 0) {
    errors.push('At least one source is required');
  } else {
    const sourceValidation = validateSources(content.sources);
    if (!sourceValidation.valid) {
      errors.push(...sourceValidation.errors);
    }
  }

  // Validate image strategy
  if (content.image_strategy) {
    if (!['wikimedia', 'ai-generated'].includes(content.image_strategy)) {
      errors.push('Image strategy must be "wikimedia" or "ai-generated"');
    }

    if (content.image_strategy === 'wikimedia' && !content.person_mentioned) {
      errors.push(
        'person_mentioned is required when image_strategy is "wikimedia"'
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate headline word count
 */
export function validateHeadlineLength(
  headline: string,
  maxWords: number
): boolean {
  const words = headline.trim().split(/\s+/);
  return words.length <= maxWords;
}

/**
 * Validate slug is URL-safe
 * Must be lowercase letters, numbers, and hyphens only
 */
export function validateSlug(slug: string): boolean {
  const slugRegex = /^[a-z0-9-]+$/;
  return slugRegex.test(slug) && slug.length > 0 && slug.length <= 200;
}

/**
 * Validate array of sources
 */
export function validateSources(sources: Source[]): ValidationResult {
  const errors: string[] = [];

  if (sources.length > 10) {
    errors.push('Too many sources (maximum 10)');
  }

  sources.forEach((source, index) => {
    // Validate title
    if (!source.title || source.title.trim().length === 0) {
      errors.push(`Source ${index + 1}: Title is required`);
    } else if (source.title.length > 500) {
      errors.push(
        `Source ${index + 1}: Title is too long (maximum 500 characters)`
      );
    }

    // Validate URL
    if (!source.url || source.url.trim().length === 0) {
      errors.push(`Source ${index + 1}: URL is required`);
    } else if (!isValidUrl(source.url)) {
      errors.push(`Source ${index + 1}: Invalid URL format`);
    }

    // Validate source name
    if (!source.source || source.source.trim().length === 0) {
      errors.push(`Source ${index + 1}: Source name is required`);
    } else if (source.source.length > 200) {
      errors.push(
        `Source ${index + 1}: Source name is too long (maximum 200 characters)`
      );
    }

    // Validate credibility
    if (!['high', 'medium', 'low'].includes(source.credibility)) {
      errors.push(
        `Source ${index + 1}: Credibility must be "high", "medium", or "low"`
      );
    }
  });

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate URL format
 */
export function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validate URL is from allowed fact-checking domains
 */
export function isFactCheckDomain(
  url: string,
  allowedDomains: string[]
): boolean {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.replace('www.', '');
    return allowedDomains.some(
      domain => hostname === domain || hostname.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

/**
 * Sanitize slug to ensure it's URL-safe
 */
export function sanitizeSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '') // Remove non-alphanumeric except spaces and hyphens
    .trim()
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Replace multiple hyphens with single hyphen
    .substring(0, 200); // Limit length
}

/**
 * Validate manipulation tactics
 */
export function validateManipulationTactics(
  tactics: string[]
): ValidationResult {
  const errors: string[] = [];

  if (tactics.length === 0) {
    errors.push('At least one manipulation tactic is required');
  }

  if (tactics.length > 10) {
    errors.push('Too many manipulation tactics (maximum 10)');
  }

  tactics.forEach((tactic, index) => {
    if (!tactic || tactic.trim().length === 0) {
      errors.push(`Manipulation tactic ${index + 1} is empty`);
    } else if (tactic.length > 500) {
      errors.push(
        `Manipulation tactic ${index + 1} is too long (maximum 500 characters)`
      );
    }
  });

  // Check for duplicates
  const uniqueTactics = new Set(tactics.map(t => t.toLowerCase().trim()));
  if (uniqueTactics.size < tactics.length) {
    errors.push('Duplicate manipulation tactics detected');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Count words in text
 */
export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(word => word.length > 0).length;
}

/**
 * Validate image prompt
 */
export function validateImagePrompt(prompt: string): ValidationResult {
  const errors: string[] = [];

  if (!prompt || prompt.trim().length === 0) {
    errors.push('Image prompt is required');
  } else if (prompt.length < 10) {
    errors.push('Image prompt is too short (minimum 10 characters)');
  } else if (prompt.length > 2000) {
    errors.push('Image prompt is too long (maximum 2000 characters)');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

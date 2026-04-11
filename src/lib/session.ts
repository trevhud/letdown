/**
 * Session management utilities for analytics tracking
 * Uses sessionStorage for per-tab tracking (cleared when tab closes)
 */

const SESSION_KEY = 'letdown_session_id';

/**
 * Get existing session ID or create a new one
 * Session persists across page reloads but is cleared when tab closes
 */
export function getOrCreateSessionId(): string {
  // Check if we're in a browser environment
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') {
    // Server-side or no sessionStorage - generate temporary ID
    return crypto.randomUUID();
  }

  // Try to get existing session ID
  let sessionId = sessionStorage.getItem(SESSION_KEY);

  if (!sessionId) {
    // Generate new session ID using crypto.randomUUID()
    sessionId = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, sessionId);
  }

  return sessionId;
}

/**
 * Clear the current session ID (for testing purposes)
 */
export function clearSessionId(): void {
  if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(SESSION_KEY);
  }
}

/**
 * Voice note helpers shared by the after-log popup and the Journal page (Phase 6a).
 * Server error text is never shown: every upload failure maps to one of two messages.
 */

export const NO_SPEECH_MESSAGE = "We couldn't hear anything in that note. Try again a little closer to the mic."
export const SAVE_FAILED_MESSAGE = "Couldn't save your voice note."

export type UploadErrorKind = 'no_speech' | 'save_failed'

/**
 * status is the HTTP status (0 for a network error or abort); body is the
 * parsed JSON, or null when the response wasn't JSON.
 */
export function uploadErrorKind(status: number, body: unknown): UploadErrorKind {
  const code = body && typeof body === 'object' ? (body as { error?: unknown }).error : undefined
  if (status === 422 && code === 'no_speech') return 'no_speech'
  return 'save_failed'
}

export function uploadErrorMessage(status: number, body: unknown): string {
  return uploadErrorKind(status, body) === 'no_speech' ? NO_SPEECH_MESSAGE : SAVE_FAILED_MESSAGE
}

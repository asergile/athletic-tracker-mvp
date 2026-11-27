/**
 * Voice note helpers shared by the after-log popup and the Journal page (Phase 6a).
 * Server error text is never shown: every upload failure maps to one of two messages.
 */

import { isRealVoiceNote } from './journalEntry'

/** The client stops waiting after 125s (the upload route allows 120s). */
export const UPLOAD_TIMEOUT_MS = 125_000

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

/**
 * After-log popup version: 'first' (P1, the fuller text) until the athlete has a
 * workout with a real voice note among their loaded workouts, then 'normal' (P2).
 */
export function popupVariant(workouts: { voice_transcription?: string | null }[] | null | undefined): 'first' | 'normal' {
  return (workouts || []).some(w => isRealVoiceNote(w.voice_transcription)) ? 'normal' : 'first'
}

export const MIC_DENIED_MESSAGE = "Microphone access is off for pbgb.ai. Turn it on in your browser's settings for this site, then tap Try again."
export const MIC_FAILED_MESSAGE = "Couldn't start recording. Try again."
export const RECORDING_FAILED_MESSAGE = "Couldn't finish that recording. Try again."

/** getUserMedia refused (denied earlier, so the browser won't ask) vs. anything else. */
export function micErrorMessage(err: unknown): string {
  const name = err && typeof err === 'object' ? (err as { name?: unknown }).name : undefined
  return name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError'
    ? MIC_DENIED_MESSAGE
    : MIC_FAILED_MESSAGE
}

export type UploadOutcome =
  | { ok: true; transcription: string; workoutAnalysis: unknown }
  | { ok: false; kind: UploadErrorKind; message: string }

/**
 * POST a recording to /api/upload. Never throws: network errors, the 125s
 * timeout, non-JSON bodies and server errors all come back as { ok: false }.
 */
export async function uploadVoiceNote(
  audio: Blob,
  filename: string,
  workoutId: string,
  accessToken: string,
  timeoutMs: number = UPLOAD_TIMEOUT_MS
): Promise<UploadOutcome> {
  const fail = (status: number, body: unknown): UploadOutcome =>
    ({ ok: false, kind: uploadErrorKind(status, body), message: uploadErrorMessage(status, body) })

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const formData = new FormData()
    formData.append('audio', audio, filename)
    formData.append('workoutId', workoutId)

    let response: Response
    try {
      response = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}` },
        body: formData,
        signal: controller.signal
      })
    } catch {
      return fail(0, null)
    }

    let body: unknown = null
    try {
      body = await response.json()
    } catch {
      body = null
    }

    const result = body as { success?: unknown; transcription?: unknown; workoutAnalysis?: unknown } | null
    if (!response.ok || !result || result.success !== true || typeof result.transcription !== 'string') {
      return fail(response.status, body)
    }
    return { ok: true, transcription: result.transcription, workoutAnalysis: result.workoutAnalysis ?? null }
  } catch {
    return fail(0, null)
  } finally {
    clearTimeout(timer)
  }
}

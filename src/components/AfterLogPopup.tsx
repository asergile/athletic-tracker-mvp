import React from 'react'
import { Check, Mic } from 'lucide-react'
import { UploadErrorKind } from '@/lib/voiceNote'

/**
 * After-log popup (Phase 6a, wireframes P1-P3). Presentational only: the
 * Log page owns the state and passes the recorder in.
 *
 * - stage 'logged': "Workout logged" with the voice note as the primary action
 *   (variant 'first' = P1, the fuller text; 'normal' = P2).
 * - stage 'recording': the recorder, the uploading line, and failures (P3).
 */
export interface AfterLogPopupProps {
  variant: 'first' | 'normal'
  stage: 'logged' | 'recording'
  uploading: boolean
  uploadError: { kind: UploadErrorKind; message: string } | null
  onAddVoiceNote: () => void
  onDismiss: () => void
  onRetryUpload: () => void
  recorder: React.ReactNode
}

const COPY = {
  first: {
    body: "Now talk it out: your sets, your times, how you felt. Up to 5 minutes. We'll transcribe it and turn it into a journal entry you can look back on.",
    dismiss: 'Skip this time'
  },
  normal: {
    body: "Talk through how it went. We'll turn it into a journal entry.",
    dismiss: 'Not now'
  }
}

export default function AfterLogPopup({
  variant,
  stage,
  uploading,
  uploadError,
  onAddVoiceNote,
  onDismiss,
  onRetryUpload,
  recorder
}: AfterLogPopupProps) {
  const saveFailed = !uploading && uploadError?.kind === 'save_failed'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-60 px-4">
      <div role="dialog" aria-modal="true" className="w-full max-w-sm bg-white rounded-3xl p-6 text-center">
        {stage === 'logged' ? (
          <>
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-green-100">
              <Check className="h-6 w-6 text-green-600" />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Workout logged</h3>
            <p className="text-sm text-gray-600 mb-5">{COPY[variant].body}</p>
            <button
              onClick={onAddVoiceNote}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-purple-600 text-white font-semibold hover:bg-purple-700 transition-colors"
            >
              <Mic className="h-5 w-5" />
              <span>Add a voice note</span>
            </button>
            <button
              onClick={onDismiss}
              className="mt-3 w-full py-2 text-sm text-gray-500 hover:text-gray-700"
            >
              {COPY[variant].dismiss}
            </button>
          </>
        ) : (
          <>
            <h3 className="text-xl font-bold text-gray-800 mb-4">Add a voice note</h3>

            {uploading && (
              <div className="mb-4 p-3 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-700">
                Turning your note into a journal entry…
              </div>
            )}

            {uploadError && !uploading && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 text-left">
                {uploadError.message}
              </div>
            )}

            {saveFailed ? (
              <button
                onClick={onRetryUpload}
                disabled={uploading}
                className="w-full py-3 px-4 rounded-xl bg-purple-600 text-white font-semibold hover:bg-purple-700 disabled:opacity-50 transition-colors"
              >
                Try again
              </button>
            ) : (
              <div className="text-left">{recorder}</div>
            )}

            <button
              onClick={onDismiss}
              className="mt-3 w-full py-2 text-sm text-gray-500 hover:text-gray-700"
            >
              Not now
            </button>
          </>
        )}
      </div>
    </div>
  )
}

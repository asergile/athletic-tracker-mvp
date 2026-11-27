import React from 'react'

/**
 * Delete workout confirm (Phase 6a, W2) and its failure state (W3). Replaces
 * the Edit Workout modal's content; the History page owns the state.
 */
export interface DeleteWorkoutConfirmProps {
  title: string        // 'Swimming · 🔥 Great'
  summary: string      // 'Thu, Nov 12 · 90 min · 4,200 yds'
  deleting: boolean
  failed: boolean
  onKeep: () => void
  onDelete: () => void
}

export default function DeleteWorkoutConfirm({ title, summary, deleting, failed, onKeep, onDelete }: DeleteWorkoutConfirmProps) {
  return (
    <div>
      <h3 className="text-xl font-bold text-gray-800 mb-4">Delete this workout?</h3>
      <div className="rounded-xl bg-gray-50 p-3 mb-4">
        <p className="font-semibold text-gray-900">{title}</p>
        <p className="text-sm text-gray-500">{summary}</p>
      </div>
      {failed ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Couldn&apos;t delete this workout. Try again.
        </p>
      ) : (
        <p className="mb-4 text-sm text-gray-600">
          Its voice note and journal entry go with it. This can&apos;t be undone.
        </p>
      )}
      <div className="flex gap-3">
        <button
          onClick={onKeep}
          disabled={deleting}
          className="flex-1 py-3 px-4 rounded-lg bg-gray-100 text-gray-700 font-medium hover:bg-gray-200 transition-colors disabled:opacity-50"
        >
          Keep it
        </button>
        <button
          onClick={onDelete}
          disabled={deleting}
          className="flex-1 py-3 px-4 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
        >
          {deleting ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </div>
  )
}

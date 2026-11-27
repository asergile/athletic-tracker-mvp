'use client'

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import VoiceRecorder from './VoiceRecorder'
import { JournalEntryBody } from './JournalEntry'
import { analysisView, isRealVoiceNote } from '../lib/journalEntry'
import { UploadErrorKind, uploadErrorKind, uploadErrorMessage, uploadVoiceNote } from '../lib/voiceNote'

const SAVE_CHANGES_FAILED = "Couldn't save your changes. Try again."

export interface WorkoutJournalProps {
  workout: {
    id: string
    voice_transcription?: string | null
    workout_analysis?: any
  }
  /** Called after a successful upload or edit so the page can reload its workouts. */
  onChanged?: () => unknown
}

/**
 * One workout's journal: "Add a voice note" until there's a real note, then
 * "Your voice note" and "Journal entry", with Edit & Re-analyze, Edit Analysis
 * and Try again. Errors show inside this block, so several workouts on one day
 * each keep their own state.
 */
export default function WorkoutJournal({ workout, onChanged }: WorkoutJournalProps) {
  const workoutId = workout.id

  const [transcriptionResult, setTranscriptionResult] = useState<string>(workout.voice_transcription || '')
  const [workoutAnalysis, setWorkoutAnalysis] = useState<any>(workout.workout_analysis || null)
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string>('')
  // Upload failure: no speech, or couldn't save (Try again resends the same recording)
  const [uploadError, setUploadError] = useState<{ kind: UploadErrorKind; message: string } | null>(null)
  const lastRecordingRef = useRef<Blob | null>(null)
  const uploadingRef = useRef(false)
  // "Try again" on a failed journal entry
  const [retryState, setRetryState] = useState<'idle' | 'running' | 'failed'>('idle')
  const retryingRef = useRef(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editedTranscription, setEditedTranscription] = useState<string>('')
  const [isEditingAnalysis, setIsEditingAnalysis] = useState(false)
  const [editedAnalysis, setEditedAnalysis] = useState<string>('')
  // Voice note shows 2 lines until "Show more"; the journal entry always shows in full.
  const [noteExpanded, setNoteExpanded] = useState(false)
  const [noteOverflows, setNoteOverflows] = useState(false)
  const noteRef = useRef<HTMLParagraphElement>(null)

  // Follow the saved row when the page reloads it or shows another workout.
  // Old rows may hold failure text instead of a note; isRealVoiceNote treats
  // those as "no voice note yet".
  useEffect(() => {
    setTranscriptionResult(workout.voice_transcription || '')
    setWorkoutAnalysis(workout.workout_analysis || null)
  }, [workoutId, workout.voice_transcription, workout.workout_analysis])

  // Collapse again when a different workout is shown.
  useEffect(() => {
    setNoteExpanded(false)
  }, [workoutId])

  // "Show more" only when the note is longer than 2 lines (measured while clamped).
  useLayoutEffect(() => {
    const el = noteRef.current
    if (!el || noteExpanded) return
    const measure = () => setNoteOverflows(el.scrollHeight > el.clientHeight + 1)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [transcriptionResult, noteExpanded, isEditing])

  const refresh = async () => {
    if (onChanged) await onChanged()
  }

  // Voice upload. Server text is never shown: failures map to
  // "no speech" or "couldn't save" (uploadErrorMessage).
  const handleVoiceUpload = async (audioBlob: Blob) => {
    if (!workoutId || uploadingRef.current) return

    uploadingRef.current = true
    lastRecordingRef.current = audioBlob
    setIsUploading(true)
    setError('')
    setUploadError(null)

    const fail = (status: number, body: unknown) =>
      setUploadError({ kind: uploadErrorKind(status, body), message: uploadErrorMessage(status, body) })

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        fail(0, null)
        return
      }

      // Same upload path as the after-log popup, including the 125s client timeout.
      const outcome = await uploadVoiceNote(audioBlob, 'workout-journal-entry.webm', workoutId, session.access_token)
      if (!outcome.ok) {
        setUploadError({ kind: outcome.kind, message: outcome.message })
        return
      }

      lastRecordingRef.current = null
      setTranscriptionResult(outcome.transcription)
      setWorkoutAnalysis(outcome.workoutAnalysis || null)
      setRetryState('idle')

      await refresh()
    } catch {
      fail(0, null)
    } finally {
      uploadingRef.current = false
      setIsUploading(false)
    }
  }

  // "Try again" on a failed journal entry: re-run the analysis on the saved transcript.
  const handleRetryAnalysis = async () => {
    if (!workoutId || retryingRef.current || !isRealVoiceNote(transcriptionResult)) return

    retryingRef.current = true
    setRetryState('running')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        setRetryState('failed')
        return
      }

      const response = await fetch('/api/reanalyze', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ workoutId, transcription: transcriptionResult })
      })
      let result: any = null
      try {
        result = await response.json()
      } catch {
        result = null
      }

      if (!response.ok || !result || result.success !== true || analysisView(result.workoutAnalysis) === 'failed') {
        setRetryState('failed')
        return
      }

      setWorkoutAnalysis(result.workoutAnalysis)
      setRetryState('idle')
      await refresh()
    } catch {
      setRetryState('failed')
    } finally {
      retryingRef.current = false
    }
  }

  const handleEditTranscription = () => {
    setEditedTranscription(transcriptionResult)
    setIsEditing(true)
  }

  const handleCancelEdit = () => {
    setIsEditing(false)
    setEditedTranscription('')
  }

  const handleSaveEdit = async () => {
    if (!workoutId || !editedTranscription.trim()) {
      setError('Cannot save empty transcription')
      return
    }

    setIsUploading(true)
    setError('')

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No valid session found')
      }

      // Send edited transcription for re-analysis
      const response = await fetch('/api/reanalyze', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          workoutId: workoutId,
          transcription: editedTranscription
        })
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error('Re-analysis failed')
      }

      setTranscriptionResult(editedTranscription)
      setWorkoutAnalysis(result.workoutAnalysis)
      setRetryState('idle')
      setIsEditing(false)
      setEditedTranscription('')

      await refresh()
    } catch {
      setError(SAVE_CHANGES_FAILED)
    } finally {
      setIsUploading(false)
    }
  }

  const handleEditAnalysis = () => {
    if (analysisView(workoutAnalysis) === 'entry') {
      setEditedAnalysis(workoutAnalysis.markdownAnalysis)
      setIsEditingAnalysis(true)
    }
  }

  const handleCancelAnalysisEdit = () => {
    setIsEditingAnalysis(false)
    setEditedAnalysis('')
  }

  const handleSaveAnalysisEdit = async () => {
    if (!workoutId || !editedAnalysis.trim()) {
      setError('Cannot save empty analysis')
      return
    }

    setIsUploading(true)
    setError('')

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No valid session found')
      }

      const response = await fetch('/api/update-analysis', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          workoutId: workoutId,
          analysis: editedAnalysis
        })
      })

      if (!response.ok) {
        throw new Error('Analysis update failed')
      }

      setWorkoutAnalysis({
        ...workoutAnalysis,
        markdownAnalysis: editedAnalysis
      })
      setIsEditingAnalysis(false)
      setEditedAnalysis('')

      await refresh()
    } catch {
      setError(SAVE_CHANGES_FAILED)
    } finally {
      setIsUploading(false)
    }
  }

  const hasVoiceNote = isRealVoiceNote(transcriptionResult)
  const journalView = hasVoiceNote ? analysisView(workoutAnalysis) : 'none'

  const card = 'bg-white rounded-2xl px-5 py-4 shadow-lg'
  const heading = 'text-base font-bold text-gray-800'
  const editLink = 'text-sm font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-50 touch-manipulation'

  return (
    <div className="space-y-3">
      {error && (
        <div className="bg-red-500 bg-opacity-10 border border-red-500 border-opacity-30 rounded-xl p-4">
          <p className="text-red-200">{error}</p>
        </div>
      )}

      {/* Voice Recording Section - shown until there's a real voice note
          (old rows holding failure text count as "no voice note yet") */}
      {!hasVoiceNote && (
        <div className={card}>
          <h3 className={`${heading} mb-3`}>Add a voice note</h3>

          {isUploading && (
            <div className="mb-4 p-3 bg-blue-50 border border-blue-200 text-blue-700 rounded-lg">
              Turning your note into a journal entry…
            </div>
          )}

          {uploadError && !isUploading && (
            <div className="mb-4 space-y-3">
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg">
                {uploadError.message}
              </div>
              {uploadError.kind === 'save_failed' && lastRecordingRef.current && (
                <button
                  onClick={() => { if (lastRecordingRef.current) handleVoiceUpload(lastRecordingRef.current) }}
                  disabled={isUploading}
                  className="w-full py-3 px-4 bg-purple-600 text-white rounded-xl font-semibold hover:bg-purple-700 disabled:opacity-50"
                >
                  Try again
                </button>
              )}
            </div>
          )}

          <VoiceRecorder
            onRecordingComplete={handleVoiceUpload}
            disabled={isUploading}
          />
        </div>
      )}

      {/* Transcription Result */}
      {hasVoiceNote && (
        <div className={card}>
          <div className="flex justify-between items-center mb-2">
            <h3 className={heading}>Your voice note</h3>
            {!isEditing && (
              <button
                onClick={handleEditTranscription}
                className={editLink}
                disabled={isUploading}
              >
                Edit
              </button>
            )}
          </div>

          {isEditing ? (
            <div className="space-y-4">
              <textarea
                value={editedTranscription}
                onChange={(e) => setEditedTranscription(e.target.value)}
                className="w-full h-32 p-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Edit the transcription to fix any errors..."
              />
              <div className="flex space-x-3">
                <button
                  onClick={handleSaveEdit}
                  disabled={isUploading || !editedTranscription.trim()}
                  className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                >
                  {isUploading ? 'Re-analyzing...' : 'Save & Re-analyze'}
                </button>
                <button
                  onClick={handleCancelEdit}
                  disabled={isUploading}
                  className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <p
                ref={noteRef}
                className={`text-[15px] leading-relaxed text-gray-700${noteExpanded ? '' : ' line-clamp-2'}`}
              >
                {transcriptionResult}
              </p>
              {(noteOverflows || noteExpanded) && (
                <button
                  type="button"
                  onClick={() => setNoteExpanded(!noteExpanded)}
                  aria-expanded={noteExpanded}
                  className="mt-1 text-sm font-semibold text-blue-600 hover:text-blue-700 touch-manipulation"
                >
                  {noteExpanded ? 'Show less' : 'Show more'}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Journal entry */}
      {journalView !== 'none' && (
        <div className={card}>
          <div className="flex justify-between items-center mb-2">
            <h3 className={heading}>Journal entry</h3>
            {!isEditingAnalysis && journalView === 'entry' && (
              <button
                onClick={handleEditAnalysis}
                className={editLink}
                disabled={isUploading}
              >
                Edit
              </button>
            )}
          </div>

          {isEditingAnalysis ? (
            <div className="space-y-4">
              <textarea
                value={editedAnalysis}
                onChange={(e) => setEditedAnalysis(e.target.value)}
                className="w-full h-64 p-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
                placeholder="Edit the workout analysis markdown..."
              />
              <div className="flex space-x-3">
                <button
                  onClick={handleSaveAnalysisEdit}
                  disabled={isUploading || !editedAnalysis.trim()}
                  className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                >
                  {isUploading ? 'Saving...' : 'Save Analysis'}
                </button>
                <button
                  onClick={handleCancelAnalysisEdit}
                  disabled={isUploading}
                  className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <JournalEntryBody
              view={journalView}
              text={workoutAnalysis?.markdownAnalysis}
              retryState={retryState}
              onRetry={handleRetryAnalysis}
              disabled={isUploading}
            />
          )}
        </div>
      )}
    </div>
  )
}

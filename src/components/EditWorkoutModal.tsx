import React, { useRef, useState } from 'react'
import DeleteWorkoutConfirm from '@/components/DeleteWorkoutConfirm'
import { dbHelpers } from '@/lib/security/enhanced-db-helpers'
import { deleteOutcome, workoutSummaryLine } from '@/lib/workoutDelete'

export interface RatingConfig {
  label: string;
  emoji: string;
  color: string;
}

export const ratingLabels: Record<number, RatingConfig> = {
  1: { label: 'Struggled', emoji: '😤', color: 'from-red-500 to-red-600' },
  2: { label: 'Solid', emoji: '😊', color: 'from-yellow-500 to-orange-500' },
  3: { label: 'Great', emoji: '🔥', color: 'from-green-500 to-emerald-600' }
}

/** The fields the form edits; pages pass their own workout type. */
export interface EditableWorkout {
  id: string;
  workout_type: string;
  duration: number;
  rating: number;
  date: string;
  distance?: number | null;
  distance_unit?: string | null;
}

interface EditingWorkout {
  id: string;
  duration: string | number; // Allow string for form inputs
  rating: number;
  date: string;
  distance?: number | string | null; // Allow string for form inputs
  type: string;
  distanceUnit?: string;
}

export interface WorkoutUpdate {
  workout_type: string;
  duration: number;
  rating: number;
  date: string;
  distance?: number;
  distance_unit?: string;
}

interface EditWorkoutModalProps {
  /** The workout as saved (the delete confirm summarizes this, not unsaved edits). */
  workout: EditableWorkout
  onClose: () => void
  /** After a successful save; the modal closes once this settles. */
  onSaved: (update: WorkoutUpdate) => unknown
  /** After a successful delete, with the reloaded list when the reload worked. */
  onDeleted: (reloaded: any[] | null) => void
}

/**
 * Edit Workout modal with delete (Phase 6a, W1-W3), shared by History and the
 * Journal. Owns the form, saving, and the delete confirm; errors stay inside.
 */
export default function EditWorkoutModal({ workout, onClose, onSaved, onDeleted }: EditWorkoutModalProps): React.ReactElement {
  const [editingWorkout, setEditingWorkout] = useState<EditingWorkout | null>(() => ({
    id: workout.id,
    type: workout.workout_type,
    duration: workout.duration,
    rating: workout.rating,
    date: workout.date,
    distance: workout.distance,
    distanceUnit: workout.distance_unit || 'miles'
  }))
  const [error, setError] = useState<string>('')
  const [isUpdating, setIsUpdating] = useState<boolean>(false)
  // Delete workout (W1-W3): the confirm replaces the modal's content
  const [confirmingDelete, setConfirmingDelete] = useState<boolean>(false)
  const [isDeleting, setIsDeleting] = useState<boolean>(false)
  const [deleteFailed, setDeleteFailed] = useState<boolean>(false)
  const deletingRef = useRef<boolean>(false)

  const handleUpdateWorkout = async (): Promise<void> => {
    if (!editingWorkout?.type || !editingWorkout?.duration || !editingWorkout?.rating || !editingWorkout?.date) {
      setError('Please fill in all required fields')
      return
    }

    setIsUpdating(true)
    setError('')

    try {
      const updateData: WorkoutUpdate = {
        workout_type: editingWorkout.type,
        duration: parseInt(editingWorkout.duration.toString()),
        rating: editingWorkout.rating,
        date: editingWorkout.date,
        distance: editingWorkout.distance ? parseFloat(editingWorkout.distance.toString()) : undefined,
        distance_unit: editingWorkout.distance ? editingWorkout.distanceUnit : undefined
      }

      const response = await dbHelpers.updateWorkout(editingWorkout.id, updateData)

      if (response.error) {
        throw response.error
      }

      await onSaved(updateData)
      onClose()
    } catch (error) {
      console.error('Error updating workout:', error)
      setError('Failed to update workout. Please try again.')
    } finally {
      setIsUpdating(false)
    }
  }

  const deleteTitle = (w: EditableWorkout): string => {
    const feel = ratingLabels[w.rating]
    return feel ? `${w.workout_type} · ${feel.emoji} ${feel.label}` : w.workout_type
  }

  const handleCancelEdit = (): void => {
    onClose()
  }

  // Delete: success closes the modal and the page takes the reloaded list.
  // A failure (W3) keeps the modal open. 0 rows deleted means reload: gone =
  // success, still listed = W3.
  const handleConfirmDelete = async (): Promise<void> => {
    if (deletingRef.current) return
    const id = workout.id
    deletingRef.current = true
    setIsDeleting(true)
    setDeleteFailed(false)
    try {
      const del = await dbHelpers.deleteWorkout(id)
      let reload: Awaited<ReturnType<typeof dbHelpers.getUserWorkouts>> | null = null
      if (!del.error) {
        reload = await dbHelpers.getUserWorkouts()
      }
      const outcome = deleteOutcome(id, del, reload)
      if (outcome === 'deleted') {
        onDeleted(reload && !reload.error && reload.data ? reload.data : null)
        onClose()
      } else {
        setDeleteFailed(true)
      }
    } catch {
      setDeleteFailed(true)
    } finally {
      deletingRef.current = false
      setIsDeleting(false)
    }
  }

  if (!editingWorkout) return <></>

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 bg-black bg-opacity-50">
      <div className="bg-white rounded-3xl p-6 m-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
        {confirmingDelete ? (
          <DeleteWorkoutConfirm
            title={deleteTitle(workout)}
            summary={workoutSummaryLine(workout)}
            deleting={isDeleting}
            failed={deleteFailed}
            onKeep={() => { setConfirmingDelete(false); setDeleteFailed(false) }}
            onDelete={handleConfirmDelete}
          />
        ) : (
        <>
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-gray-800">Edit Workout</h3>
          <button
            onClick={handleCancelEdit}
            className="text-gray-500 hover:text-gray-700 p-2"
            disabled={isUpdating}
          >
            ×
          </button>
        </div>
        
        {error && (
          <div className="bg-red-500 bg-opacity-10 border border-red-500 border-opacity-30 rounded-xl p-4 mb-4">
            <p className="text-red-600">{error}</p>
          </div>
        )}
        
        <div className="space-y-4">
          {/* Workout Type */}
          <div>
            <label className="block text-gray-700 font-medium mb-2">Activity</label>
            <input
              type="text"
              value={editingWorkout.type}
              onChange={(e) => setEditingWorkout(prev => prev ? ({ ...prev, type: e.target.value }) : null)}
              className="w-full p-3 border border-gray-200 rounded-lg focus:border-blue-500 focus:outline-none"
              placeholder="e.g., Running, Swimming"
              disabled={isUpdating}
            />
          </div>
          
          {/* Duration */}
          <div>
            <label className="block text-gray-700 font-medium mb-2">Duration (minutes)</label>
            <input
              type="number"
              value={editingWorkout.duration}
              onChange={(e) => setEditingWorkout(prev => prev ? ({ ...prev, duration: e.target.value }) : null)}
              className="w-full p-3 border border-gray-200 rounded-lg focus:border-blue-500 focus:outline-none"
              placeholder="45"
              min="1"
              disabled={isUpdating}
            />
          </div>
          
          {/* Distance (Optional) */}
          <div>
            <label className="block text-gray-700 font-medium mb-2">Distance (optional)</label>
            <div className="flex space-x-3">
              <input
                type="number"
                step="0.1"
                value={editingWorkout.distance || ''}
                onChange={(e) => setEditingWorkout(prev => prev ? ({ ...prev, distance: e.target.value }) : null)}
                className="min-w-0 flex-1 p-3 border border-gray-200 rounded-lg focus:border-blue-500 focus:outline-none"
                placeholder="5.2"
                disabled={isUpdating}
              />
              <select
                value={editingWorkout.distanceUnit || 'miles'}
                onChange={(e) => setEditingWorkout(prev => prev ? ({ ...prev, distanceUnit: e.target.value }) : null)}
                className="w-28 p-3 border border-gray-200 rounded-lg focus:border-blue-500 focus:outline-none bg-white"
                disabled={isUpdating}
              >
                <option value="miles">miles</option>
                <option value="kilometers">km</option>
                <option value="meters">meters</option>
                <option value="yards">yards</option>
              </select>
            </div>
          </div>
          
          {/* Date */}
          <div>
            <label className="block text-gray-700 font-medium mb-2">Date</label>
            <input
              type="date"
              value={editingWorkout.date}
              onChange={(e) => setEditingWorkout(prev => prev ? ({ ...prev, date: e.target.value }) : null)}
              className="w-full p-3 border border-gray-200 rounded-lg focus:border-blue-500 focus:outline-none"
              disabled={isUpdating}
            />
          </div>
          
          {/* Rating */}
          <div>
            <label className="block text-gray-700 font-medium mb-2">How did it go?</label>
            <div className="grid grid-cols-3 gap-3">
              {Object.entries(ratingLabels).map(([rating, config]) => (
                <button
                  key={rating}
                  onClick={() => setEditingWorkout(prev => prev ? ({ ...prev, rating: parseInt(rating) }) : null)}
                  disabled={isUpdating}
                  className={`p-4 rounded-xl transition-all duration-200 disabled:opacity-50 ${
                    editingWorkout.rating === parseInt(rating)
                      ? `bg-gradient-to-r ${config.color} text-white shadow-lg`
                      : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <div className="text-2xl mb-1">{config.emoji}</div>
                  <div className="font-medium text-sm">{config.label}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
        
        {/* Action Buttons */}
        <div className="flex space-x-3 mt-6">
          <button
            onClick={handleCancelEdit}
            disabled={isUpdating}
            className="flex-1 py-3 px-4 rounded-lg bg-gray-100 text-gray-700 font-medium hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleUpdateWorkout}
            disabled={isUpdating || !editingWorkout.type || !editingWorkout.duration || !editingWorkout.rating || !editingWorkout.date}
            className="flex-1 py-3 px-4 rounded-lg bg-gradient-to-r from-blue-500 to-purple-600 text-white font-medium hover:shadow-lg transition-all disabled:opacity-50"
          >
            {isUpdating ? (
              <div className="flex items-center justify-center space-x-2">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                <span>Updating...</span>
              </div>
            ) : (
              'Save Changes'
            )}
          </button>
        </div>

        {/* W1: delete link under a divider */}
        <div className="mt-6 border-t border-gray-100 pt-4 text-center">
          <button
            onClick={() => { setConfirmingDelete(true); setDeleteFailed(false); setError('') }}
            disabled={isUpdating}
            className="text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
          >
            Delete workout
          </button>
        </div>
        </>
        )}
      </div>
    </div>
  )
}

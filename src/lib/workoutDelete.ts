/**
 * Delete workout (Phase 6a, wireframes W1-W3): what counts as success, and the
 * one-line summary shown on the confirm.
 */
import { shortDateLabel } from './activityGrid'
import { formatDistance, normalizeUnit } from './trends'

export type DeleteResponse = { data: number | null; error: unknown }
export type ReloadResponse = { data: { id: string }[] | null; error: unknown }

/**
 * - An error from the delete: failed (W3).
 * - More than 0 rows deleted: deleted.
 * - 0 rows deleted (already gone, or blocked): reload the list. Gone means
 *   deleted; still listed, or the reload itself failed, means failed (W3).
 */
export function deleteOutcome(workoutId: string, del: DeleteResponse, reload: ReloadResponse | null): 'deleted' | 'failed' {
  if (del.error) return 'failed'
  if ((del.data ?? 0) > 0) return 'deleted'
  if (!reload || reload.error || !reload.data) return 'failed'
  return reload.data.some(w => w.id === workoutId) ? 'failed' : 'deleted'
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** 'Thu, Nov 12 · 90 min · 4,200 yds' (distance only when there is one). */
export function workoutSummaryLine(w: { date: string; duration: number; distance?: number | null; distance_unit?: string | null }): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w.date)
  const day = m ? WEEKDAYS[new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()] : null
  const parts = [day ? `${day}, ${shortDateLabel(w.date)}` : w.date, `${w.duration} min`]
  if (w.distance) {
    const unit = normalizeUnit(w.distance_unit)
    parts.push(unit ? formatDistance(w.distance, unit) : `${w.distance}${w.distance_unit ? ` ${w.distance_unit}` : ''}`)
  }
  return parts.join(' · ')
}

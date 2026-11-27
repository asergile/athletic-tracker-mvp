/**
 * Journal page (Phase 6b): which day to open and what that day shows. The
 * Journal shows journal entries only: workouts with a real voice note.
 *
 * Pure and string-based like activityGrid: dates are local 'YYYY-MM-DD'
 * strings compared as strings; "today" is passed in by the caller from
 * getLocalDateString(). Never derive a date from toISOString().
 */
import { parseDateParam } from './utils'
import { shiftDays } from './activityGrid'
import { isRealVoiceNote } from './journalEntry'

export interface JournalWorkout {
  id: string
  date: string
  created_at?: string
  voice_transcription?: string | null
}

/** A journal entry = a workout with a real voice note (old failure text doesn't count). */
export const isEntry = (w: JournalWorkout): boolean => isRealVoiceNote(w.voice_transcription)

/** Dates that have at least one entry, oldest first, no duplicates. */
export function entryDates(workouts: JournalWorkout[], today: string): string[] {
  const dates = new Set<string>()
  for (const w of workouts) {
    if (isEntry(w) && parseDateParam(w.date, today)) dates.add(w.date)
  }
  return Array.from(dates).sort()
}

/** The next entry day after `date` (dir 1) or before it (dir -1), or null at the ends. */
export function adjacentEntryDate(dates: string[], date: string, dir: 1 | -1): string | null {
  if (dir === 1) return dates.find(d => d > date) ?? null
  for (let i = dates.length - 1; i >= 0; i--) if (dates[i] < date) return dates[i]
  return null
}

export interface OpenTarget {
  /** Day to show first, or null when there's nothing to show (no entries). */
  date: string | null
  /** A linked workout without an entry, shown on its own with the recorder. */
  focusWorkoutId: string | null
  /** ?workout= names a workout that isn't loaded: look it up by id. */
  fetchWorkoutId: string | null
}

/**
 * Which day the Journal opens on (entries only):
 * 1. ?workout=<id> loaded: its day; if it has no entry yet, it's shown on its
 *    own with the recorder (History's mic button).
 * 2. ?workout=<id> not loaded: look it up; meanwhile fall through to 3-5.
 * 3. ?date= a real, non-future day with an entry: that day.
 * 4. Today, if it has an entry.
 * 5. The most recent entry; null when there are no entries.
 */
export function resolveOpenTarget(
  params: { date?: string | null; workout?: string | null },
  workouts: JournalWorkout[],
  today: string
): OpenTarget {
  const dates = entryDates(workouts, today)
  const workoutId = params.workout ? params.workout.trim() : ''
  if (workoutId) {
    const found = workouts.find(w => w.id === workoutId)
    if (found && parseDateParam(found.date, today)) {
      return { date: found.date, focusWorkoutId: isEntry(found) ? null : found.id, fetchWorkoutId: null }
    }
  }
  const fetchWorkoutId = workoutId && !workouts.some(w => w.id === workoutId) ? workoutId : null
  const dateParam = parseDateParam(params.date ?? null, today)
  let date: string | null = null
  if (dateParam && dates.includes(dateParam)) date = dateParam
  else if (dates.includes(today)) date = today
  else if (dates.length > 0) date = dates[dates.length - 1]
  return { date, focusWorkoutId: null, fetchWorkoutId }
}

/**
 * What the Journal shows for a day, in logged order: the day's entries, plus
 * the focused workout (linked from History's mic button) if it's on that day.
 */
export function journalDayWorkouts<T extends JournalWorkout>(workouts: T[], date: string, focusWorkoutId: string | null = null): T[] {
  return workouts
    .filter(w => w.date === date && (isEntry(w) || w.id === focusWorkoutId))
    .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** 'YYYY-MM-DD' -> 'Fri, Nov 27' (weekday from the date string, not the device clock). */
export function weekdayDateLabel(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return date
  const weekday = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()
  return `${WEEKDAYS[weekday]}, ${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}`
}

/** Day heading: 'Today · Fri, Nov 27', 'Yesterday · Thu, Nov 26', else 'Wed, Nov 25'. */
export function dayHeading(date: string, today: string): string {
  const label = weekdayDateLabel(date)
  if (date === today) return `Today · ${label}`
  if (date === shiftDays(today, -1)) return `Yesterday · ${label}`
  return label
}

/**
 * True when the day may be missing workouts because only the newest `limit`
 * are loaded: the load hit the limit and the day is on or before the oldest
 * loaded workout's date.
 */
export function dayMayBeIncomplete(
  date: string,
  loadedCount: number,
  oldestLoadedDate: string | null,
  limit: number
): boolean {
  return loadedCount >= limit && !!oldestLoadedDate && date <= oldestLoadedDate
}

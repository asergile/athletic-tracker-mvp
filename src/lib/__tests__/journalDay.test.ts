import { describe, it, expect } from 'vitest'
import {
  adjacentEntryDate, dayHeading, dayMayBeIncomplete, entryDates, isEntry,
  journalDayWorkouts, resolveOpenTarget, weekdayDateLabel
} from '../journalDay'

const TODAY = '2026-11-27'
const NOTE = 'Felt smooth today.'
const FAILED = '[Voice note recorded at 6:02 PM] - Transcription failed: timeout'
const workouts = [
  { id: 'a', date: '2026-11-27', created_at: '2026-11-27T21:00:00Z', voice_transcription: NOTE },
  { id: 'b', date: '2026-11-26', created_at: '2026-11-26T20:00:00Z' },
  { id: 'c2', date: '2026-11-23', created_at: '2026-11-23T22:30:00Z' },
  { id: 'c1', date: '2026-11-23', created_at: '2026-11-23T11:00:00Z', voice_transcription: NOTE },
  { id: 'f', date: '2026-11-20', created_at: '2026-11-20T11:00:00Z', voice_transcription: FAILED },
  { id: 'd', date: '2026-10-02', created_at: '2026-10-02T12:00:00Z', voice_transcription: NOTE }
]

describe('entries', () => {
  it('counts only real voice notes', () => {
    expect(workouts.filter(isEntry).map(w => w.id)).toEqual(['a', 'c1', 'd'])
  })
  it('lists entry days oldest first', () => {
    expect(entryDates(workouts, TODAY)).toEqual(['2026-10-02', '2026-11-23', '2026-11-27'])
  })
  it('steps to the next and previous entry day, skipping days without one', () => {
    const dates = entryDates(workouts, TODAY)
    expect(adjacentEntryDate(dates, '2026-11-27', -1)).toBe('2026-11-23')
    expect(adjacentEntryDate(dates, '2026-11-23', -1)).toBe('2026-10-02')
    expect(adjacentEntryDate(dates, '2026-10-02', -1)).toBe(null)
    expect(adjacentEntryDate(dates, '2026-11-23', 1)).toBe('2026-11-27')
    expect(adjacentEntryDate(dates, '2026-11-27', 1)).toBe(null)
    expect(adjacentEntryDate(dates, '2026-11-26', 1)).toBe('2026-11-27')
  })
})

describe('resolveOpenTarget', () => {
  it('opens today when today has an entry', () => {
    expect(resolveOpenTarget({}, workouts, TODAY)).toEqual({ date: TODAY, focusWorkoutId: null, fetchWorkoutId: null })
  })
  it('opens the most recent entry when today has none', () => {
    expect(resolveOpenTarget({}, workouts, '2026-11-28').date).toBe('2026-11-27')
    expect(resolveOpenTarget({}, workouts.filter(w => w.id !== 'a'), TODAY).date).toBe('2026-11-23')
  })
  it('opens nothing when there are no entries', () => {
    expect(resolveOpenTarget({}, workouts.filter(w => !isEntry(w)), TODAY).date).toBe(null)
  })
  it('opens ?date= only when that day has an entry', () => {
    expect(resolveOpenTarget({ date: '2026-11-23' }, workouts, TODAY).date).toBe('2026-11-23')
    expect(resolveOpenTarget({ date: '2026-11-26' }, workouts, TODAY).date).toBe(TODAY)
    expect(resolveOpenTarget({ date: '2026-02-31' }, workouts, TODAY).date).toBe(TODAY)
    expect(resolveOpenTarget({ date: '2026-11-28' }, workouts, TODAY).date).toBe(TODAY)
  })
  it('opens a linked entry on its day', () => {
    expect(resolveOpenTarget({ workout: 'd' }, workouts, TODAY)).toEqual({ date: '2026-10-02', focusWorkoutId: null, fetchWorkoutId: null })
  })
  it('focuses a linked workout without an entry (History mic button)', () => {
    expect(resolveOpenTarget({ workout: 'b' }, workouts, TODAY)).toEqual({ date: '2026-11-26', focusWorkoutId: 'b', fetchWorkoutId: null })
    expect(resolveOpenTarget({ workout: 'f' }, workouts, TODAY).focusWorkoutId).toBe('f')
  })
  it('asks to fetch a linked workout that is not loaded, opening the usual day meanwhile', () => {
    expect(resolveOpenTarget({ workout: 'zzz' }, workouts, TODAY)).toEqual({ date: TODAY, focusWorkoutId: null, fetchWorkoutId: 'zzz' })
  })
})

describe('journalDayWorkouts', () => {
  it('shows only entries, in logged order', () => {
    expect(journalDayWorkouts(workouts, '2026-11-23').map(w => w.id)).toEqual(['c1'])
    expect(journalDayWorkouts(workouts, '2026-11-26')).toEqual([])
  })
  it('adds the focused workout on its day, in logged order', () => {
    expect(journalDayWorkouts(workouts, '2026-11-23', 'c2').map(w => w.id)).toEqual(['c1', 'c2'])
    expect(journalDayWorkouts(workouts, '2026-11-26', 'b').map(w => w.id)).toEqual(['b'])
  })
})

describe('labels', () => {
  it('weekdayDateLabel', () => {
    expect(weekdayDateLabel('2026-11-27')).toBe('Fri, Nov 27')
    expect(weekdayDateLabel('2026-03-01')).toBe('Sun, Mar 1')
    expect(weekdayDateLabel('2028-02-29')).toBe('Tue, Feb 29')
  })
  it('dayHeading', () => {
    expect(dayHeading('2026-11-27', TODAY)).toBe('Today · Fri, Nov 27')
    expect(dayHeading('2026-11-26', TODAY)).toBe('Yesterday · Thu, Nov 26')
    expect(dayHeading('2026-11-25', TODAY)).toBe('Wed, Nov 25')
    expect(dayHeading('2026-12-31', '2027-01-01')).toBe('Yesterday · Thu, Dec 31')
  })
})

describe('dayMayBeIncomplete', () => {
  it('only at the load limit, on or before the oldest loaded day', () => {
    expect(dayMayBeIncomplete('2025-01-05', 500, '2025-01-05', 500)).toBe(true)
    expect(dayMayBeIncomplete('2025-01-04', 500, '2025-01-05', 500)).toBe(true)
    expect(dayMayBeIncomplete('2025-01-06', 500, '2025-01-05', 500)).toBe(false)
    expect(dayMayBeIncomplete('2025-01-04', 499, '2025-01-05', 500)).toBe(false)
    expect(dayMayBeIncomplete('2025-01-04', 500, null, 500)).toBe(false)
  })
})

import { describe, it, expect } from 'vitest'
import { deleteOutcome, workoutSummaryLine } from '../workoutDelete'

describe('deleteOutcome', () => {
  it('is failed when the delete returns an error', () => {
    expect(deleteOutcome('w1', { data: null, error: new Error('x') }, null)).toBe('failed')
  })

  it('is deleted when a row was deleted', () => {
    expect(deleteOutcome('w1', { data: 1, error: null }, null)).toBe('deleted')
  })

  it('is deleted when 0 rows were deleted and the workout is gone after reload', () => {
    expect(deleteOutcome('w1', { data: 0, error: null }, { data: [{ id: 'w2' }], error: null })).toBe('deleted')
    expect(deleteOutcome('w1', { data: 0, error: null }, { data: [], error: null })).toBe('deleted')
  })

  it('is failed when 0 rows were deleted and the workout is still listed', () => {
    expect(deleteOutcome('w1', { data: 0, error: null }, { data: [{ id: 'w1' }], error: null })).toBe('failed')
  })

  it('is failed when 0 rows were deleted and the reload failed', () => {
    expect(deleteOutcome('w1', { data: 0, error: null }, { data: [], error: new Error('x') })).toBe('failed')
    expect(deleteOutcome('w1', { data: 0, error: null }, null)).toBe('failed')
  })
})

describe('workoutSummaryLine', () => {
  it('shows day, date, minutes and distance', () => {
    expect(workoutSummaryLine({ date: '2026-11-12', duration: 90, distance: 4200, distance_unit: 'yards' })).toBe('Thu, Nov 12 · 90 min · 4,200 yds')
    expect(workoutSummaryLine({ date: '2026-11-27', duration: 15, distance: 0.25, distance_unit: 'kilometers' })).toBe('Fri, Nov 27 · 15 min · 0.3 km')
  })

  it('leaves distance out when there is none', () => {
    expect(workoutSummaryLine({ date: '2026-03-08', duration: 45 })).toBe('Sun, Mar 8 · 45 min')
  })

  it('keeps an unknown unit as stored', () => {
    expect(workoutSummaryLine({ date: '2026-11-12', duration: 30, distance: 12, distance_unit: 'laps' })).toBe('Thu, Nov 12 · 30 min · 12 laps')
  })
})

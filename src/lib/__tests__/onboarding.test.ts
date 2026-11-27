import { describe, it, expect } from 'vitest'
import { daysUntilEvent, firstNameOf, suggestedWorkoutCount, welcomeHeadline } from '../onboarding'
import { getLocalDateString } from '../utils'

describe('firstNameOf / welcomeHeadline', () => {
  it('uses the first word of the display name', () => {
    expect(firstNameOf('Alain Sergile')).toBe('Alain')
    expect(firstNameOf('  Jo  ')).toBe('Jo')
    expect(welcomeHeadline(firstNameOf('Alain Sergile'))).toBe('Welcome, Alain')
  })

  it('falls back to "Welcome to PBGB" when the name is missing', () => {
    expect(firstNameOf(null)).toBeNull()
    expect(firstNameOf(undefined)).toBeNull()
    expect(firstNameOf('   ')).toBeNull()
    expect(welcomeHeadline(null)).toBe('Welcome to PBGB')
  })
})

describe('create-goal dates', () => {
  it("today's min is the local date, even on a US evening", () => {
    // 11:30 pm local on Nov 27: toISOString() would already say Nov 28 west of UTC
    expect(getLocalDateString(new Date(2026, 10, 27, 23, 30))).toBe('2026-11-27')
    // 12:30 am local on Nov 28: toISOString() would still say Nov 27 east of UTC
    expect(getLocalDateString(new Date(2026, 10, 28, 0, 30))).toBe('2026-11-28')
  })

  it('counts days across a DST change', () => {
    expect(daysUntilEvent('2026-03-07', '2026-03-09')).toBe(2)
    expect(daysUntilEvent('2026-10-31', '2026-11-02')).toBe(2)
    expect(daysUntilEvent('2026-03-28', '2026-03-30')).toBe(2)
  })

  it('counts days across a year change', () => {
    expect(daysUntilEvent('2026-12-30', '2027-01-02')).toBe(3)
  })

  it('is 0 on the day and null for past or invalid dates', () => {
    expect(daysUntilEvent('2026-11-27', '2026-11-27')).toBe(0)
    expect(daysUntilEvent('2026-11-27', '2026-11-26')).toBeNull()
    expect(daysUntilEvent('2026-11-27', '')).toBeNull()
    expect(daysUntilEvent('2026-11-27', '2026-02-30')).toBeNull()
  })

  it('suggests ceil(max(days, 1) / 7 * frequency) workouts', () => {
    expect(suggestedWorkoutCount('2026-11-27', '2026-12-25', 4)).toBe(16)
    expect(suggestedWorkoutCount('2026-11-27', '2026-11-27', 4)).toBe(1)
    expect(suggestedWorkoutCount('2026-11-27', '2026-11-28', 3)).toBe(1)
    expect(suggestedWorkoutCount('2026-12-30', '2027-01-02', 5)).toBe(3)
    expect(suggestedWorkoutCount('2026-11-27', '2026-11-26', 4)).toBe(0)
    expect(suggestedWorkoutCount('2026-11-27', '2026-12-25', 0)).toBe(0)
  })

  it('a US evening date and the event date give the same count in every time zone', () => {
    const today = getLocalDateString(new Date(2026, 10, 27, 21, 0))
    expect(today).toBe('2026-11-27')
    expect(daysUntilEvent(today, '2026-12-04')).toBe(7)
  })
})

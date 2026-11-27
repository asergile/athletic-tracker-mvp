/**
 * Onboarding helpers (Phase 6a).
 */
import { daysBetween, isCalendarDate } from './seasons'

/** First word of the display name, or null (the card then says "Welcome to PBGB"). */
export function firstNameOf(displayName: string | null | undefined): string | null {
  if (typeof displayName !== 'string') return null
  const first = displayName.trim().split(/\s+/)[0]
  return first ? first : null
}

export const welcomeHeadline = (firstName: string | null): string =>
  firstName ? `Welcome, ${firstName}` : 'Welcome to PBGB'

/**
 * Create-goal dates, on 'YYYY-MM-DD' strings only (today from getLocalDateString()).
 * daysUntilEvent: null unless the event date is a real date today or later.
 */
export function daysUntilEvent(today: string, eventDate: string): number | null {
  if (!isCalendarDate(today) || !isCalendarDate(eventDate)) return null
  const days = daysBetween(today, eventDate)
  return days >= 0 ? days : null
}

/** ceil(max(days, 1) / 7 * weeklyFrequency); 0 when there is no valid future date. */
export function suggestedWorkoutCount(today: string, eventDate: string, weeklyFrequency: number): number {
  const days = daysUntilEvent(today, eventDate)
  if (days === null || !(weeklyFrequency > 0)) return 0
  return Math.ceil((Math.max(days, 1) / 7) * weeklyFrequency)
}

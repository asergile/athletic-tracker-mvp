import React from 'react'
import Link from 'next/link'
import { BarChart3, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react'
import type { CalendarDay, MonthSummary } from '../lib/activityGrid'
import { feelStyle } from '../lib/feelColors'
import { useHorizontalSwipe } from '../hooks/useHorizontalSwipe'
import { formatTotalTime } from '../lib/utils'

export const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/**
 * Page color for the calendar's light text and the week strip's background.
 * History is purple; the Journal is teal. Class names are written out in full
 * so Tailwind keeps them.
 */
export type CalendarTone = 'purple' | 'teal'

export const CALENDAR_TONES: Record<CalendarTone, { text: string; strip: string }> = {
  purple: { text: 'text-purple-200', strip: 'bg-purple-950/95' },
  teal: { text: 'text-cyan-200', strip: 'bg-cyan-950/95' }
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`

/** 32px rounded-square day cell, shared by the month calendar and the week strip. */
export const DayCell: React.FC<{
  day: CalendarDay | null
  selected: boolean
  dimmed?: boolean
  onSelect: (date: string) => void
  tone?: CalendarTone
  /** False makes a past day non-tappable (Journal: days without an entry). */
  selectable?: boolean
}> = ({ day, selected, dimmed = false, onSelect, tone = 'purple', selectable = true }) => {
  if (!day) return <div className="h-8 w-8" aria-hidden="true" />

  const style = feelStyle(day.ratings)
  let look: string
  if (style) {
    look = 'text-white font-bold'
  } else if (day.isFuture) {
    look = 'border border-white/[0.08] text-white/30'
  } else {
    look = day.isToday ? 'text-white font-bold' : CALENDAR_TONES[tone].text
  }
  // outline (not ring) so the gap between cell and ring shows the card behind it
  const ring = selected
    ? ' outline outline-2 outline-offset-2 outline-white'
    : day.isToday
      ? ' outline outline-1 outline-offset-2 outline-white/40'
      : ''

  return (
    <button
      type="button"
      disabled={day.isFuture || !selectable}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(day.date)
      }}
      aria-label={day.date}
      aria-pressed={selected}
      className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm transition-opacity touch-manipulation disabled:cursor-default ${look}${ring}${dimmed ? ' opacity-40' : ''}`}
      style={style}
    >
      {day.dayOfMonth}
    </button>
  )
}

export const MonthNav: React.FC<{
  title: string
  onPrev: () => void
  onNext: () => void
  canNext: boolean
  small?: boolean
}> = ({ title, onPrev, onNext, canNext, small = false }) => (
  <div className="flex items-center gap-1">
    <button
      type="button"
      onClick={onPrev}
      aria-label="Previous month"
      className="flex h-9 w-9 items-center justify-center rounded-lg text-white hover:bg-white/10"
    >
      <ChevronLeft className="h-5 w-5" />
    </button>
    <span className={`font-bold text-white ${small ? 'text-base' : 'text-lg'}`}>{title}</span>
    <button
      type="button"
      onClick={onNext}
      disabled={!canNext}
      aria-label="Next month"
      className="flex h-9 w-9 items-center justify-center rounded-lg text-white hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent"
    >
      <ChevronRight className="h-5 w-5" />
    </button>
  </div>
)

/** Opens the Trends page; shared by the month calendar and the week strip. */
export const TrendsButton: React.FC = () => (
  <Link
    href="/trends"
    className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/20 touch-manipulation"
  >
    <BarChart3 className="h-4 w-4" />
    Trends
  </Link>
)

export const WeekdayHeader: React.FC<{ tone?: CalendarTone }> = ({ tone = 'purple' }) => (
  <div className="grid grid-cols-7 justify-items-center">
    {WEEKDAY_LABELS.map((label, i) => (
      <div key={i} className={`text-[11px] font-semibold ${CALENDAR_TONES[tone].text}`}>
        {label}
      </div>
    ))}
  </div>
)

interface MonthCalendarProps {
  title: string
  weeks: (CalendarDay | null)[][]
  summary: MonthSummary
  selectedDate: string | null
  onSelectDate: (date: string) => void
  onPrevMonth: () => void
  onNextMonth: () => void
  canNextMonth: boolean
  tone?: CalendarTone
  /** Journal only: a handle at the bottom that folds the month back to one week. */
  onCollapse?: () => void
  /** Journal only: which days can be tapped (days with an entry). Default: all past days. */
  isSelectable?: (date: string) => boolean
}

/** History month calendar card (wireframe B2.3), Monday-first. */
const MonthCalendar: React.FC<MonthCalendarProps> = ({
  title,
  weeks,
  summary,
  selectedDate,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  canNextMonth,
  tone = 'purple',
  onCollapse,
  isSelectable
}) => {
  const swipe = useHorizontalSwipe(
    () => { if (canNextMonth) onNextMonth() },
    onPrevMonth
  )

  return (
    <div
      {...swipe}
      className="bg-white bg-opacity-10 backdrop-blur-sm rounded-xl px-3 pt-2 pb-4"
    >
      <div className="flex items-center justify-between">
        <MonthNav title={title} onPrev={onPrevMonth} onNext={onNextMonth} canNext={canNextMonth} />
        <TrendsButton />
      </div>

      <p className={`px-2 mb-3 text-sm ${CALENDAR_TONES[tone].text}`}>
        {plural(summary.days, 'day')}
        <span className="mx-2 text-white/30">|</span>
        {plural(summary.workouts, 'workout')}
        <span className="mx-2 text-white/30">|</span>
        {formatTotalTime(summary.minutes)}
      </p>

      <WeekdayHeader tone={tone} />
      <div className="mt-2 space-y-2">
        {weeks.map((week, i) => (
          <div key={i} className="grid grid-cols-7 justify-items-center">
            {week.map((day, j) => (
              <DayCell
                key={day ? day.date : `blank-${i}-${j}`}
                day={day}
                selected={!!day && day.date === selectedDate}
                onSelect={onSelectDate}
                tone={tone}
                selectable={!day || !isSelectable || isSelectable(day.date)}
              />
            ))}
          </div>
        ))}
      </div>
      {onCollapse && (
        <button
          type="button"
          onClick={onCollapse}
          aria-label="Show one week"
          className={`-mb-2 mt-2 flex w-full items-center justify-center py-1.5 ${CALENDAR_TONES[tone].text} hover:text-white`}
        >
          <ChevronUp className="h-5 w-5" />
        </button>
      )}
    </div>
  )
}

export default MonthCalendar

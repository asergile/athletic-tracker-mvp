'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Edit, Mic, Plus } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import AuthScreen from '@/components/AuthScreen'
import LoadingScreen from '@/components/LoadingScreen'
import FeedbackButton from '@/components/FeedbackButton'
import StandardNavigation from '@/components/StandardNavigation'
import MonthCalendar from '@/components/MonthCalendar'
import WeekStrip from '@/components/WeekStrip'
import WorkoutJournal from '@/components/WorkoutJournal'
import EditWorkoutModal, { WorkoutUpdate } from '@/components/EditWorkoutModal'
import { dbHelpers } from '@/lib/security/enhanced-db-helpers'
import { feelStyle } from '@/lib/feelColors'
import { useHorizontalSwipe } from '@/hooks/useHorizontalSwipe'
import { formatTotalTime, getLocalDateString } from '@/lib/utils'
import {
  buildMonthCalendar,
  buildWeek,
  groupRatingsByDate,
  monthOf,
  monthTitle,
  shiftDays,
  shiftMonth,
  summarizeMonth,
  weekStartOf
} from '@/lib/activityGrid'
import {
  adjacentEntryDate,
  dayHeading,
  dayMayBeIncomplete,
  entryDates,
  isEntry,
  journalDayWorkouts,
  resolveOpenTarget
} from '@/lib/journalDay'

// getUserWorkouts() returns at most this many rows (newest first).
const WORKOUT_LOAD_LIMIT = 500

interface Workout {
  id: string
  workout_type: string
  duration: number
  rating: number
  date: string
  distance?: number
  distance_unit?: string
  created_at: string
  voice_transcription?: string | null
  workout_analysis?: any
}

const FEEL_LABELS: Record<number, string> = { 1: 'Struggled', 2: 'Solid', 3: 'Great' }

/** '1h 30m · 4200 yards · Great' */
const workoutLine = (w: Workout): string => {
  const parts = [formatTotalTime(w.duration)]
  if (w.distance) parts.push(`${w.distance} ${w.distance_unit || ''}`.trim())
  if (FEEL_LABELS[w.rating]) parts.push(FEEL_LABELS[w.rating])
  return parts.join(' · ')
}

/**
 * Journal (Phase 6b, wireframes D7 / D8, with D3.5 / D4 for the calendar):
 * journal entries only, i.e. workouts with a real voice note. Only entry days
 * are colored and tappable; swiping the day moves to the next or previous
 * entry, swiping the week strip changes weeks. A workout without an entry is
 * shown only when linked directly (?workout=<id>, History's mic button).
 */
export default function JournalPage(): React.ReactElement {
  const { user, loading, isHydrated } = useAuth()

  const today = useMemo(() => getLocalDateString(), [])
  const [workouts, setWorkouts] = useState<Workout[]>([])
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [focusWorkoutId, setFocusWorkoutId] = useState<string | null>(null)
  const [stripWeek, setStripWeek] = useState<string>(() => weekStartOf(today))
  const [expanded, setExpanded] = useState<boolean>(false)
  const [month, setMonth] = useState<string>(monthOf(today))
  const [linkProblem, setLinkProblem] = useState<string>('')
  const [editingWorkout, setEditingWorkout] = useState<Workout | null>(null)
  const openedRef = useRef(false)
  const dayRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)

  const showDate = useCallback((date: string) => {
    setSelectedDate(date)
    setStripWeek(weekStartOf(date))
    setMonth(monthOf(date))
    // Keep the URL on the day shown, so Back or a reload returns here.
    try {
      window.history.replaceState(null, '', `/journal?date=${date}`)
    } catch {
      // URL update is a convenience only
    }
  }, [])

  // Load the newest 500 workouts. A failed first load shows an error with
  // Try again; a failed reload (after a voice note or edit) keeps what's shown.
  const loadWorkouts = useCallback(async (): Promise<boolean> => {
    const response = await dbHelpers.getUserWorkouts(WORKOUT_LOAD_LIMIT)
    if (response.error || !response.data) return false
    const loaded = response.data as Workout[]
    setWorkouts(prev => {
      // Keep a linked workout fetched by id that is older than the newest 500.
      const oldest = loaded[loaded.length - 1]?.date ?? ''
      const extra = prev.filter(p => !loaded.some(w => w.id === p.id) && p.date < oldest)
      return [...loaded, ...extra]
    })
    return true
  }, [])

  const firstLoad = useCallback(async () => {
    setLoadState('loading')
    const ok = await loadWorkouts()
    setLoadState(ok ? 'ready' : 'failed')
  }, [loadWorkouts])

  // Keyed on the id, not the user object: auth events such as a token refresh
  // replace the object, and reloading then would wipe a recording in progress.
  const userId = user?.id
  useEffect(() => {
    if (userId) firstLoad()
  }, [userId, firstLoad])

  // Once loaded, open the day the link asked for (once per visit).
  useEffect(() => {
    if (loadState !== 'ready' || openedRef.current) return
    openedRef.current = true
    let params: URLSearchParams
    try {
      params = new URLSearchParams(window.location.search)
    } catch {
      params = new URLSearchParams()
    }
    const target = resolveOpenTarget({ date: params.get('date'), workout: params.get('workout') }, workouts, today)
    setFocusWorkoutId(target.focusWorkoutId)
    if (target.date) showDate(target.date)
    if (!target.fetchWorkoutId) return
    const id = target.fetchWorkoutId
    ;(async () => {
      const res = await dbHelpers.getWorkout(id)
      if (res.error) {
        setLinkProblem("Couldn't open that workout. Check your connection and try again.")
        return
      }
      const found = res.data as Workout | null
      if (!found || found.date > today) {
        setLinkProblem("Couldn't find that workout.")
        return
      }
      setWorkouts(prev => (prev.some(w => w.id === found.id) ? prev : [...prev, found]))
      setFocusWorkoutId(isEntry(found) ? null : found.id)
      showDate(found.date)
    })()
  }, [loadState, workouts, today, showDate])

  // ===== Entries and calendar data (entries only) =====
  const entries = useMemo(() => workouts.filter(isEntry), [workouts])
  const dates = useMemo(() => entryDates(workouts, today), [workouts, today])
  const ratingsByDate = useMemo(() => groupRatingsByDate(entries), [entries])
  const stripDays = useMemo(() => buildWeek(stripWeek, ratingsByDate, today), [stripWeek, ratingsByDate, today])
  const monthWeeks = useMemo(() => buildMonthCalendar(month, ratingsByDate, today), [month, ratingsByDate, today])
  const monthSummary = useMemo(() => summarizeMonth(entries, month), [entries, month])
  const dayWorkouts = useMemo(
    () => (selectedDate ? journalDayWorkouts(workouts, selectedDate, focusWorkoutId) : []),
    [workouts, selectedDate, focusWorkoutId]
  )
  const isSelectable = useCallback((date: string) => dates.includes(date), [dates])

  // If the shown day no longer has anything (e.g. a workout was deleted),
  // move to the nearest entry, or to the empty Journal when there are none.
  useEffect(() => {
    if (loadState !== 'ready' || !openedRef.current || !selectedDate || dayWorkouts.length > 0) return
    const next = adjacentEntryDate(dates, selectedDate, -1) ?? adjacentEntryDate(dates, selectedDate, 1)
    setFocusWorkoutId(null)
    if (next) showDate(next)
    else setSelectedDate(null)
  }, [loadState, selectedDate, dayWorkouts.length, dates, showDate])

  const currentMonth = monthOf(today)
  const currentWeek = weekStartOf(today)
  // The strip's month: the selected day's month while it's in the shown week,
  // else the month the shown week starts in. Days outside it are dimmed.
  const selectedInStrip = !!selectedDate && selectedDate >= stripWeek && selectedDate <= shiftDays(stripWeek, 6)
  const stripMonth = monthOf(selectedInStrip && selectedDate ? selectedDate : stripWeek)
  const oldestLoadedDate = workouts.length > 0
    ? workouts.reduce((min, w) => (w.date < min ? w.date : min), workouts[0].date)
    : null
  const mayBeIncomplete = !!selectedDate &&
    dayMayBeIncomplete(selectedDate, workouts.length, oldestLoadedDate, WORKOUT_LOAD_LIMIT)

  // ===== Navigation =====
  const goToDate = (date: string): void => {
    setLinkProblem('')
    if (focusWorkoutId && !workouts.some(w => w.id === focusWorkoutId && w.date === date)) setFocusWorkoutId(null)
    showDate(date)
    setExpanded(false)
    // If the day's entries start above the screen, bring them into view under the strip.
    requestAnimationFrame(() => {
      const top = dayRef.current?.getBoundingClientRect().top
      if (top !== undefined && top < 0) {
        const offset = (stripRef.current?.offsetHeight ?? 150) + 16
        window.scrollTo({ top: top + window.scrollY - offset, behavior: 'smooth' })
      }
    })
  }

  const stepEntry = (dir: 1 | -1): void => {
    if (!selectedDate) return
    const next = adjacentEntryDate(dates, selectedDate, dir)
    if (next) goToDate(next)
  }

  // Swipe the day: left = newer entry, right = older. Not inside a text box,
  // so placing the cursor while editing a note doesn't turn the page.
  const daySwipe = useHorizontalSwipe(() => stepEntry(1), () => stepEntry(-1))
  const onDayTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement
    if (target.closest('textarea, input, [contenteditable="true"]')) return
    daySwipe.onTouchStart(e)
  }

  // Edit (shared with History). A save follows the workout if its date
  // changed; if the reload fails, the edit is applied to what's shown.
  const handleSaved = async (edited: Workout, update: WorkoutUpdate): Promise<void> => {
    const ok = await loadWorkouts()
    if (!ok) setWorkouts(prev => prev.map(w => (w.id === edited.id ? { ...w, ...update } : w)))
    if (update.date !== edited.date) showDate(update.date)
  }

  // A delete leaves the day; the empty-day effect moves to the nearest entry.
  const handleDeleted = (id: string): void => {
    setWorkouts(prev => prev.filter(w => w.id !== id))
    if (focusWorkoutId === id) setFocusWorkoutId(null)
  }

  const openMonth = (target: string): void => {
    setMonth(target)
    setExpanded(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (loading || !isHydrated) {
    return <LoadingScreen />
  }

  if (!user) {
    return <AuthScreen />
  }

  if (loadState === 'loading') {
    return <LoadingScreen />
  }

  const noEntries = loadState === 'ready' && !selectedDate

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-900 via-cyan-900 to-slate-900">
      <div className="px-4 pt-12 pb-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-white mb-1">Journal</h1>
            <p className="text-cyan-200 text-sm">In your words</p>
          </div>
          <StandardNavigation currentPage="journal" />
        </div>
      </div>

      <div className="px-4 pb-8">
        {loadState === 'failed' ? (
          <div className="rounded-2xl bg-white/10 p-5 text-center">
            <p className="text-white font-semibold mb-3">Couldn&apos;t load your journal.</p>
            <button
              type="button"
              onClick={firstLoad}
              className="rounded-xl bg-white/20 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/30 touch-manipulation"
            >
              Try again
            </button>
          </div>
        ) : noEntries ? (
          <>
            {linkProblem && <p className="mb-3 px-1 text-sm text-cyan-100">{linkProblem}</p>}
            <div className="flex flex-col items-center gap-3 rounded-2xl bg-white/10 px-6 py-8 text-center">
              <Mic className="h-7 w-7 text-cyan-200" aria-hidden="true" />
              <p className="text-[17px] font-bold text-white">No journal entries yet</p>
              <p className="text-sm text-cyan-100">After you log a workout, add a voice note and it shows up here.</p>
              <Link
                href="/"
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-purple-600 py-3 font-semibold text-white hover:shadow-lg"
              >
                <Plus className="h-5 w-5" />
                <span>Log a workout</span>
              </Link>
            </div>
          </>
        ) : (
          <>
            {expanded ? (
              <div className="mb-4">
                <MonthCalendar
                  title={monthTitle(month)}
                  weeks={monthWeeks}
                  summary={monthSummary}
                  selectedDate={selectedDate}
                  onSelectDate={goToDate}
                  onPrevMonth={() => setMonth(shiftMonth(month, -1))}
                  onNextMonth={() => setMonth(shiftMonth(month, 1))}
                  canNextMonth={month < currentMonth}
                  tone="teal"
                  onCollapse={() => setExpanded(false)}
                  isSelectable={isSelectable}
                />
              </div>
            ) : (
              <>
                {/* Direct child of the content column so it can stick while the day scrolls. */}
                <WeekStrip
                  ref={stripRef}
                  title={monthTitle(stripMonth)}
                  month={stripMonth}
                  days={stripDays}
                  selectedDate={selectedDate}
                  onSelectDate={goToDate}
                  onPrevMonth={() => openMonth(shiftMonth(monthOf(stripWeek), -1))}
                  onNextMonth={() => openMonth(shiftMonth(monthOf(stripWeek), 1))}
                  canNextMonth={monthOf(stripWeek) < currentMonth}
                  onPrevWeek={() => setStripWeek(shiftDays(stripWeek, -7))}
                  onNextWeek={() => setStripWeek(shiftDays(stripWeek, 7))}
                  canNextWeek={stripWeek < currentWeek}
                  onExpand={() => openMonth(monthOf(selectedDate || today))}
                  tone="teal"
                  placement="inline"
                  isSelectable={isSelectable}
                />
                <div className="h-4" aria-hidden="true" />
              </>
            )}

            {linkProblem && (
              <p className="mb-3 px-1 text-sm text-cyan-100">{linkProblem}</p>
            )}

            {selectedDate && (
              <div ref={dayRef} className="space-y-3" onTouchStart={onDayTouchStart} onTouchEnd={daySwipe.onTouchEnd}>
                <h2 className="px-1 text-[17px] font-bold text-white">{dayHeading(selectedDate, today)}</h2>

                {dayWorkouts.map((w, i) => (
                  <div key={w.id} className={`space-y-3${i > 0 ? ' pt-3' : ''}`}>
                    <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-lg">
                      <div className="h-8 w-8 flex-none rounded-lg" style={feelStyle([w.rating])} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[17px] font-bold text-gray-900">{w.workout_type}</p>
                        <p className="text-sm font-medium text-gray-500">{workoutLine(w)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingWorkout(w)}
                        className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gray-100 transition-all hover:bg-gray-200"
                        title="Edit workout"
                        aria-label="Edit workout"
                      >
                        <Edit className="h-5 w-5 text-gray-600" />
                      </button>
                    </div>
                    <WorkoutJournal workout={w} onChanged={loadWorkouts} />
                  </div>
                ))}

                {mayBeIncomplete && (
                  <p className="px-1 pt-2 text-center text-xs text-cyan-200">
                    Only your most recent {WORKOUT_LOAD_LIMIT} workouts are loaded, so older entries may be missing.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Outside the day's swipe area, so touches in the form don't change the day. */}
      {editingWorkout && (
        <EditWorkoutModal
          workout={editingWorkout}
          onClose={() => setEditingWorkout(null)}
          onSaved={(update) => handleSaved(editingWorkout, update)}
          onDeleted={() => handleDeleted(editingWorkout.id)}
        />
      )}

      <FeedbackButton />
    </div>
  )
}

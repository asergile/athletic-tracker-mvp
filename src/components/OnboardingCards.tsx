import React from 'react'
import Image from 'next/image'
import { ChevronLeft, Mic } from 'lucide-react'
import JournalEntry from '@/components/JournalEntry'
import { feelStyle } from '@/lib/feelColors'
import { welcomeHeadline } from '@/lib/onboarding'

/**
 * Onboarding cards (Phase 6a, wireframes O1.1, O2.1, O3.2). Presentational:
 * the page owns the step and the save. Full screen on the Log page's blue,
 * three progress segments, back arrow on cards 2-3, one white button in a
 * fixed spot. Motion is CSS-only, plays when a card appears, and only runs
 * with motion-safe: (with reduce motion everything shows at once).
 */
export interface OnboardingCardsProps {
  step: 1 | 2 | 3
  firstName: string | null
  onNext: () => void
  onBack: () => void
  onFinish: () => void
}

const delay = (ms: number): React.CSSProperties => ({ animationDelay: `${ms}ms` })

function Progress({ step }: { step: number }) {
  return (
    <div className="flex gap-1.5" aria-label={`Step ${step} of 3`}>
      {[1, 2, 3].map(i => (
        <div key={i} className={`h-1 w-7 rounded-sm ${i === step ? 'bg-white' : 'bg-white bg-opacity-30'}`} />
      ))}
    </div>
  )
}

function Welcome({ firstName }: { firstName: string | null }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      <Image src="/images/Logo PB white.png" alt="PB" width={80} height={80} className="h-20 w-20 object-contain" priority />
      <p className="mt-2 text-sm text-blue-200">Personal Best Goal Buddy</p>
      <h1 className="mt-6 text-3xl font-bold text-white">{welcomeHeadline(firstName)}</h1>
      <p className="mt-3 text-lg font-semibold text-blue-100">PBGB is your voice-powered performance journal.</p>
      <p className="mt-3 max-w-xs text-sm text-blue-100">
        Log every workout in seconds, then talk it through. We turn what you say into a journal you can look back on.
      </p>
    </div>
  )
}

const DEMO_ENTRY = '### Main set (1,000 yds)\n- 10×100 free @ 1:30, holding 1:12\n### Training notes\n- Last two felt heavy, held the pace anyway'

function LogItTalkItOut() {
  return (
    <div className="flex flex-1 flex-col">
      <h1 className="text-center text-3xl font-bold text-white">Log it, then talk it out</h1>
      <p className="mt-2 text-center text-sm text-blue-100">
        Add your workout, then tell us how it went. We transcribe it and turn it into a journal entry.
      </p>
      <div className="mt-8 space-y-3">
        <div className="motion-safe:animate-fade-up flex items-center justify-between rounded-xl bg-white bg-opacity-10 p-3" style={delay(300)}>
          <div>
            <p className="font-semibold text-white">Swimming</p>
            <p className="text-xs text-blue-200">60 min · 3,200 yds</p>
          </div>
          <span className="rounded-lg bg-green-500 px-2 py-1 text-xs font-semibold text-white">🔥 Great</span>
        </div>
        <div className="motion-safe:animate-fade-up flex gap-3 rounded-xl bg-white bg-opacity-10 p-3" style={delay(1600)}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-purple-600">
            <Mic className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-xs font-medium text-blue-200">Voice note · 0:42</p>
            <p className="text-sm text-white">
              “Main set was 10 by 100 free on the 1:30, held 1:12s. Last two felt heavy but I hung on…”
            </p>
          </div>
        </div>
        <div className="motion-safe:animate-fade-up rounded-xl bg-white p-4" style={delay(2900)}>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-gray-500">Journal entry</p>
          <JournalEntry text={DEMO_ENTRY} />
        </div>
      </div>
    </div>
  )
}

// Demo Activity Grid: 5 weeks (columns) by 7 days (rows, Monday first).
// 1 Struggled, 2 Solid, 3 Great, [2, 3] two workouts, 0 none, -1 future day.
const DEMO_WEEKS: (number | number[])[][] = [
  [3, 0, 2, 0, 3, 0, 0],
  [2, 3, 0, 1, 3, 0, 2],
  [3, 2, 3, 0, [2, 3], 3, 0],
  [1, 3, 2, 3, 0, 3, 0],
  [3, 2, 0, 3, 3, -1, -1],
]
const TODAY = { week: 4, day: 4 }

function DemoGrid() {
  let order = 0
  return (
    <div className="flex justify-center gap-1">
      {DEMO_WEEKS.map((week, w) => (
        <div key={w} className="flex flex-col gap-1">
          {week.map((day, d) => {
            const ratings = Array.isArray(day) ? day : day > 0 ? [day] : []
            const isToday = w === TODAY.week && d === TODAY.day
            if (day === -1) {
              return <div key={d} className="h-5 w-5 rounded-[4px] border border-white border-opacity-30" />
            }
            const fill = ratings.length > 0 ? delay(150 + 45 * order++) : undefined
            return (
              <div key={d} className={`relative h-5 w-5 rounded-[4px] bg-white bg-opacity-10 ${isToday ? 'ring-2 ring-white' : ''}`}>
                {ratings.length > 0 && (
                  <div className="motion-safe:animate-fill-in absolute inset-0 rounded-[4px]" style={{ ...feelStyle(ratings), ...fill }} />
                )}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function SeeYourWorkAddUp() {
  return (
    <div className="flex flex-1 flex-col">
      <h1 className="text-center text-3xl font-bold text-white">See your work add up</h1>
      <p className="mt-2 text-center text-sm text-blue-100">
        Every workout gets banked toward your goals. Your squares fill in by how it felt, and your volume adds up by week, season or training block.
      </p>
      <div className="mt-6 rounded-xl bg-white bg-opacity-10 p-4">
        <DemoGrid />
        <p className="mt-3 text-center text-sm font-semibold text-white">This week · 4 workouts · 4h 10m of 5h goal</p>
      </div>
      <div className="motion-safe:animate-fade-up mt-3 rounded-xl bg-white bg-opacity-10 p-4" style={delay(1700)}>
        <div className="flex items-center justify-between">
          <span className="rounded-md bg-white bg-opacity-15 px-2 py-1 text-xs font-semibold text-white">Swim season 2026–27</span>
          <span className="text-xs text-blue-200">Week 11</span>
        </div>
        <div className="mt-3 flex justify-between text-sm">
          <span className="font-medium text-white">Swimming</span>
          <span className="font-semibold text-white">38,400 yds · 24 sessions</span>
        </div>
        <div className="mt-2 flex justify-between text-sm">
          <span className="font-medium text-white">Dryland</span>
          <span className="font-semibold text-white">9h 20m · 14 sessions</span>
        </div>
      </div>
    </div>
  )
}

export default function OnboardingCards(props: OnboardingCardsProps) {
  const { step, firstName, onNext, onBack, onFinish } = props
  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-[max(env(safe-area-inset-top),16px)]">
      <div className="relative flex h-10 items-center justify-center">
        {step > 1 && (
          <button
            onClick={onBack}
            aria-label="Back"
            className="absolute left-0 flex h-9 w-9 items-center justify-center rounded-lg bg-white bg-opacity-10 text-white hover:bg-opacity-20"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <Progress step={step} />
      </div>

      <div key={step} className="mx-auto flex w-full max-w-md flex-1 flex-col pt-8">
        {step === 1 && <Welcome firstName={firstName} />}
        {step === 2 && <LogItTalkItOut />}
        {step === 3 && <SeeYourWorkAddUp />}
      </div>

      {/* Bottom: one button in the same spot on every card. */}
      <div className="mx-auto w-full max-w-md pb-2 pt-6">
        <button
          onClick={step === 3 ? onFinish : onNext}
          className="w-full rounded-xl bg-white py-4 text-lg font-semibold text-blue-900 transition-shadow hover:shadow-lg"
        >
          {step === 3 ? 'Log my first workout' : 'Next'}
        </button>
      </div>
    </div>
  )
}

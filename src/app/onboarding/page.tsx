'use client'

import React, { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { dbHelpers } from '@/lib/security/enhanced-db-helpers'
import OnboardingCards from '@/components/OnboardingCards'
import { firstNameOf } from '@/lib/onboarding'

/**
 * Onboarding (Phase 6a): three cards (O1.1, O2.1, O3.2) that end on
 * "Log my first workout". No goal setup during onboarding (decided 11/27/26).
 */
export default function OnboardingPage(): React.ReactElement {
  const router = useRouter()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [firstName, setFirstName] = useState<string | null>(null)
  const finishingRef = useRef(false)

  // First name for "Welcome, {first name}"; on any failure the card says "Welcome to PBGB".
  useEffect(() => {
    let cancelled = false
    dbHelpers.getMyProfile()
      .then(({ data }) => {
        if (!cancelled) setFirstName(firstNameOf(data?.display_name))
      })
      .catch(() => {
        if (!cancelled) setFirstName(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // "Log my first workout": onboarding is done. Set the flag and open Log.
  const handleFinish = async () => {
    if (finishingRef.current) return
    finishingRef.current = true
    await dbHelpers.markOnboardingComplete()
    router.push('/')
  }

  return (
    <OnboardingCards
      step={step}
      firstName={firstName}
      onNext={() => setStep(s => (s === 1 ? 2 : 3))}
      onBack={() => setStep(s => (s === 3 ? 2 : 1))}
      onFinish={handleFinish}
    />
  )
}

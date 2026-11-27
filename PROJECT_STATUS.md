# Project status

**Last updated:** 2026-11-27
**Production:** live at [pbgb.ai](https://pbgb.ai)

## What's live

- Workout logging: quick manual entry; after each log, a popup makes the voice note the main next step (fuller explanation until the athlete's first voice note)
- Log page Activity Grid: calendar heatmap of recent weeks, colored by how each workout felt
- History: month calendar with a collapsing week strip, and that month's workouts; "Add workout for <date>"
- Trends: Week and Month totals per activity (distance or time), compared with the previous period, plus weekly goal progress; Season totals for any season that has started
- Seasons: named date ranges (a sport's season or a training block) set up in Profile › Seasons
- Performance Journal: per-workout page with the voice note and a formatted journal entry (no raw markdown), clear states for notes that aren't about a workout or couldn't be processed, and Try again; opened from a History workout card or right after a voice note
- Delete a workout from the History edit modal, with a confirm
- Goals and events with progress tracking, archive and unarchive
- Profiles: username, display name, 13+ age gate; change password
- Onboarding: a three-card walkthrough of the voice journal (log it, talk it out, see your work add up) that ends on "Log my first workout"
- Sign-in with Google or email and password

## Current phase

Phases 1–5 are in production. Phase 6a (voice journal first-run: Journal display fixes, after-log popup, onboarding, delete workout) is on staging. The plan, phase history and design decisions are in the PBGB Claude Project (`claude/activity-grid-implementation-plan.md`, `claude/activity-grid-decisions.md`, `claude/phase-6a-spec.md`).

Next: Phase 6b, rethinking the Journal (design first).

## In flight

- Nothing in flight.

## Open decisions

- Open questions in the profiles and sharing PRD.
- Pricing model (under consideration).
- Journal: what it should be and how athletes reach it (Phase 6b).

## Backlog

- Pinned items in `project-docs/pinned-items.md`: navigation at large text sizes, data caching between pages.
- 7 lint warnings (React hook dependencies, one `<img>`): fix when working in those files.
- `/onboarding/create-goal` is no longer linked from the app (onboarding has no goal step): remove it or reuse it.
- Goals page date picker sets its minimum date with `toISOString()`; switch to `getLocalDateString()`.
- Restyle the voice recorder (round progress bar and recording dot).
- Upgrade to Next 15 and ESLint 9 (ESLint 8 is past end of support).
- Set up a custom email sender for sign-in emails before a growth push.
- `project-docs/deployment-guide.md` predates the move to Next.js: rewrite or remove.
- Later items for the Activity Grid work (Career view, loading workouts by date range instead of the 500 cap, helping athletes fill in missing distance, and more) are listed in the implementation plan.

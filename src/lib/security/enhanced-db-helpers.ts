/**
 * Enhanced Security Database Helpers for Athletic Tracker MVP
 * Phase 1: Core Infrastructure - TypeScript Conversion
 * Complete drop-in replacement for original dbHelpers with enterprise-grade security
 */

import { supabase } from '../supabase'
import { 
  validateWorkoutData, 
  validateProfileData,
  sanitizeText,
  sanitizeNumber,
  sanitizeDate,
  formatSecureError
} from './input-validation'
import { getLocalDateString } from '../utils'
import { cleanSeasonName, validateSeason } from '../seasons'
import type { Season, SeasonFields } from '../seasons'

// ===== TYPESCRIPT INTERFACES =====

interface DatabaseResponse<T> {
  data: T | null
  error: Error | null
}

interface DatabaseArrayResponse<T> {
  data: T[]
  error: Error | null
}

interface Workout {
  id: string
  user_id: string
  workout_type: string
  duration: number
  rating: number
  date: string
  distance?: number
  distance_unit?: string
  created_at: string  // Required in history page
  updated_at?: string
}

interface WorkoutData {
  workout_type: string
  duration: number
  rating: number
  date?: string
  distance?: number
  distance_unit?: string
}

interface FeedbackData {
  message: string
  page_context?: string
  user_agent?: string
}

interface SupabaseError {
  code?: string
  message?: string
}

interface AuthUser {
  id: string
  email?: string
}

interface AuthResponse {
  data: {
    user: AuthUser | null
  }
  error: SupabaseError | null
}

// ===== CORE WORKOUT FUNCTIONS =====

async function createWorkout(workoutData: WorkoutData): Promise<DatabaseResponse<Workout>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const validatedData = validateWorkoutData(workoutData);
    
    // In practice validatedData.date is always already set here (see
    // validateWorkoutData's own fallback), but this stays as a defensive
    // second layer rather than assuming that invariant holds forever.
    let workoutDate = validatedData.date;
    if (!workoutDate) {
      workoutDate = getLocalDateString();
    }

    const secureWorkoutData = {
      user_id: user.id,
      workout_type: validatedData.workout_type,
      duration: validatedData.duration,
      rating: validatedData.rating,
      date: workoutDate,
      distance: validatedData.distance,
      distance_unit: validatedData.distance_unit
    };

    const { data, error } = await supabase
      .from('workouts')
      .insert([secureWorkoutData])
      .select()
      .single()

    if (error) {
      console.error('Enhanced security - create workout error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to save workout') }
    }

    return { data, error: null }
  } catch (validationError: any) {
    const secureError = formatSecureError(validationError, 'creating workout');
    return { data: null, error: new Error(secureError) }
  }
}

// ===== PROFILE MANAGEMENT FUNCTIONS =====

async function getUserProfile(): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    if (error && error.code !== 'PGRST116') { // Not found is ok
      console.error('Enhanced security - get user profile error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to retrieve profile') }
    }

    return { data: data || null, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'retrieving user profile');
    return { data: null, error: new Error(secureError) }
  }
}

async function updateUserProfile(profileData: any): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const validatedData = validateProfileData(profileData);

    const { data, error } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        ...validatedData,
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (error) {
      console.error('Enhanced security - update user profile error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to update profile') }
    }

    return { data, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'updating user profile');
    return { data: null, error: new Error(secureError) }
  }
}

// ===== IDENTITY: USERNAME, DISPLAY NAME, DATE OF BIRTH =====

export interface MyProfile {
  display_name: string | null
  username: string | null
  username_changed_at: string | null
  has_date_of_birth: boolean
  /** True when display name, username and date of birth are all set */
  is_complete: boolean
}

export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/

/**
 * Get the signed-in user's public profile fields plus whether a date of birth is on file.
 * The date of birth itself is never returned to the UI.
 */
async function getMyProfile(): Promise<DatabaseResponse<MyProfile>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const [profileRes, dobRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('display_name, username, username_changed_at')
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('private_profiles')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle()
    ])

    if (profileRes.error || dobRes.error) {
      console.error('Enhanced security - get my profile error:', {
        code: profileRes.error?.code || dobRes.error?.code,
        userId: user.id
      })
      return { data: null, error: new Error('Unable to retrieve profile') }
    }

    const displayName = profileRes.data?.display_name ?? null
    const username = profileRes.data?.username ?? null
    const hasDob = !!dobRes.data

    return {
      data: {
        display_name: displayName,
        username,
        username_changed_at: profileRes.data?.username_changed_at ?? null,
        has_date_of_birth: hasDob,
        is_complete: !!displayName && !!username && hasDob
      },
      error: null
    }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'retrieving profile');
    return { data: null, error: new Error(secureError) }
  }
}

/**
 * Update display name and/or username. Errors come back as user-readable messages.
 */
async function updateMyProfile(updates: { display_name?: string; username?: string }): Promise<DatabaseResponse<MyProfile>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const payload: { display_name?: string; username?: string } = {}
    if (updates.display_name !== undefined) {
      payload.display_name = validateProfileData({ display_name: updates.display_name.trim() }).display_name
    }
    if (updates.username !== undefined) {
      const username = updates.username.trim()
      if (!USERNAME_PATTERN.test(username)) {
        return { data: null, error: new Error('Usernames are 3–20 letters, numbers or underscores.') }
      }
      payload.username = username
    }

    const { error } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', user.id)

    if (error) {
      const msg = error.message || ''
      if (error.code === '23505') {
        return { data: null, error: new Error('That username is taken.') }
      }
      if (msg.includes('username_change_limit')) {
        return { data: null, error: new Error('You can change your username once every 30 days.') }
      }
      if (msg.includes('profiles_username_not_reserved')) {
        return { data: null, error: new Error('That username is reserved. Try another.') }
      }
      if (msg.includes('profiles_username_format')) {
        return { data: null, error: new Error('Usernames are 3–20 letters, numbers or underscores.') }
      }
      console.error('Enhanced security - update my profile error:', { code: error.code, userId: user.id })
      return { data: null, error: new Error('Unable to update profile') }
    }

    return getMyProfile()
  } catch (err: any) {
    const secureError = formatSecureError(err, 'updating profile');
    return { data: null, error: new Error(secureError) }
  }
}

/**
 * Check whether a username is free (the user's own current username counts as available).
 */
async function isUsernameAvailable(username: string): Promise<DatabaseResponse<boolean>> {
  try {
    const candidate = username.trim()
    if (!USERNAME_PATTERN.test(candidate)) {
      return { data: false, error: null }
    }
    const { data, error } = await supabase.rpc('username_available', { p_username: candidate })
    if (error) {
      return { data: null, error: new Error('Unable to check username') }
    }
    return { data: !!data, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'checking username');
    return { data: null, error: new Error(secureError) }
  }
}

/**
 * Save date of birth once (YYYY-MM-DD). The database rejects under-13 dates;
 * that case returns the error message 'under_13' so the UI can show the block screen.
 */
async function saveDateOfBirth(dateOfBirth: string): Promise<DatabaseResponse<boolean>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
      return { data: null, error: new Error('Enter a valid date of birth.') }
    }

    const { error } = await supabase
      .from('private_profiles')
      .insert({ user_id: user.id, date_of_birth: dateOfBirth })

    if (error) {
      const msg = error.message || ''
      if (msg.includes('under_13')) return { data: null, error: new Error('under_13') }
      if (msg.includes('dob_in_future') || msg.includes('dob_invalid')) {
        return { data: null, error: new Error('Enter a valid date of birth.') }
      }
      if (error.code === '23505') return { data: true, error: null } // already on file
      console.error('Enhanced security - save DOB error:', { code: error.code, userId: user.id })
      return { data: null, error: new Error('Unable to save date of birth') }
    }
    return { data: true, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'saving date of birth');
    return { data: null, error: new Error(secureError) }
  }
}

// ===== SECURITY & AUDIT FUNCTIONS =====

async function getUserAuditHistory(): Promise<DatabaseArrayResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: [], error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('audit_log')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100)

    if (error) {
      console.error('Enhanced security - get audit history error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: [], error: new Error('Unable to retrieve audit history') }
    }

    return { data: data || [], error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'retrieving audit history');
    return { data: [], error: new Error(secureError) }
  }
}

async function checkSuspiciousActivity(): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    // Check for suspicious patterns in the last 24 hours
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const { data, error } = await supabase
      .from('audit_log')
      .select('action, created_at')
      .eq('user_id', user.id)
      .gte('created_at', oneDayAgo)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Enhanced security - check suspicious activity error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to check activity') }
    }

    // Analyze for suspicious patterns (simplified implementation)
    const activities = data || [];
    const suspicious = {
      high_frequency: activities.length > 100, // More than 100 actions in 24h
      rapid_changes: false, // Could add more sophisticated logic
      unusual_timing: false // Could add timezone-based analysis
    };

    return { data: { suspicious, activity_count: activities.length }, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'checking suspicious activity');
    return { data: null, error: new Error(secureError) }
  }
}

async function getUserWorkouts(limit: number = 500): Promise<DatabaseArrayResponse<Workout>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: [], error: new Error('Authentication required') }
    }

    const sanitizedLimit = sanitizeNumber(limit, { min: 1, max: 1000, defaultValue: 500 }) || 500;

    const { data, error } = await supabase
      .from('workouts')
      .select('*')
      .eq('user_id', user.id)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(sanitizedLimit)

    if (error) {
      console.error('Enhanced security - get workouts error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: [], error: new Error('Unable to retrieve workouts') }
    }

    return { data: data || [], error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'retrieving workouts');
    return { data: [], error: new Error(secureError) }
  }
}

const WORKOUT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * One of the signed-in user's workouts by id (the Journal uses it for links to
 * a workout older than the newest 500). { data: null, error: null } means it
 * doesn't exist or isn't theirs; error means the lookup itself failed.
 */
async function getWorkout(id: string): Promise<DatabaseResponse<Workout>> {
  try {
    if (typeof id !== 'string' || !WORKOUT_ID_RE.test(id)) {
      return { data: null, error: null }
    }

    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('workouts')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (error) {
      console.error('Enhanced security - get workout error:', {
        code: error.code,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to retrieve workout') }
    }

    return { data: data || null, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'retrieving workout');
    return { data: null, error: new Error(secureError) }
  }
}

async function submitFeedback(feedbackData: FeedbackData): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    if (!feedbackData.message || typeof feedbackData.message !== 'string') {
      return { data: null, error: new Error('Feedback message is required') }
    }

    const sanitizedMessage = sanitizeText(feedbackData.message, { maxLength: 1000 })
    
    const { data, error } = await supabase
      .from('feedback')
      .insert([{
        user_id: user.id,
        user_email: user.email || 'unknown@example.com',
        message: sanitizedMessage,
        page_context: feedbackData.page_context || '',
        user_agent: feedbackData.user_agent || ''
      }])
      .select()
      .single()
    
    if (error) {
      console.error('Enhanced security - feedback submission error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to submit feedback') }
    }
    
    return { data, error: null }
  } catch (validationError: any) {
    const secureError = formatSecureError(validationError, 'submitting feedback');
    return { data: null, error: new Error(secureError) }
  }
}

// ===== WORKOUT MANAGEMENT FUNCTIONS =====

async function updateWorkout(id: string, updateData: Partial<WorkoutData>): Promise<DatabaseResponse<Workout>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const validatedData = validateWorkoutData(updateData as WorkoutData);

    const { data, error } = await supabase
      .from('workouts')
      .update({
        workout_type: validatedData.workout_type,
        duration: validatedData.duration,
        rating: validatedData.rating,
        date: validatedData.date,
        distance: validatedData.distance,
        distance_unit: validatedData.distance_unit
      })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single()

    if (error) {
      console.error('Enhanced security - update workout error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to update workout') }
    }

    return { data, error: null }
  } catch (validationError: any) {
    const secureError = formatSecureError(validationError, 'updating workout');
    return { data: null, error: new Error(secureError) }
  }
}

// Returns how many rows were deleted (0 when the workout was already gone or
// the delete was blocked), so the caller can tell those apart from a success.
async function deleteWorkout(id: string): Promise<DatabaseResponse<number>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('workouts')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)
      .select('id')

    if (error) {
      console.error('Enhanced security - delete workout error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to delete workout') }
    }

    return { data: data ? data.length : 0, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'deleting workout');
    return { data: null, error: new Error(secureError) }
  }
}

async function getWorkoutStats(userId?: string): Promise<DatabaseResponse<any>> {
  return { data: null, error: new Error('Not implemented yet') }
}

// ===== USER SETTINGS FUNCTIONS =====

async function getUserSettings(): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', user.id)
      .single()

    if (error && error.code !== 'PGRST116') { // Not found is ok, we'll use defaults
      console.error('Enhanced security - get user settings error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to retrieve settings') }
    }

    // Return defaults if no settings found
    const defaultSettings = {
      distance_unit_cardio: 'miles',
      distance_unit_swimming: 'meters',
      weekly_goal_minutes: 300,
      weekly_workout_frequency: 4
    };

    // The database stores weekly_goal_hours; the UI works in weekly_goal_minutes.
    const settings = data
      ? { ...data, weekly_goal_minutes: Math.round(Number(data.weekly_goal_hours ?? 5) * 60) }
      : defaultSettings

    return { data: settings, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'retrieving user settings');
    return { data: null, error: new Error(secureError) }
  }
}

async function updateUserSettings(settingsData: any): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    // The UI sends weekly_goal_minutes; the database column is weekly_goal_hours.
    const { weekly_goal_minutes, ...rest } = settingsData || {}
    const row: Record<string, any> = { user_id: user.id, ...rest }
    if (weekly_goal_minutes !== undefined) {
      const hours = Math.round((Number(weekly_goal_minutes) / 60) * 100) / 100
      if (!(hours > 0) || hours > 99.99) {
        return { data: null, error: new Error('Weekly goal must be more than 0 minutes.') }
      }
      row.weekly_goal_hours = hours
    }

    const { data, error } = await supabase
      .from('user_settings')
      .upsert(row)
      .select()
      .single()

    if (error) {
      console.error('Enhanced security - update user settings error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to update settings') }
    }

    return { data, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'updating user settings');
    return { data: null, error: new Error(secureError) }
  }
}

async function updateWeeklyFrequency(): Promise<DatabaseResponse<any>> {
  return { data: null, error: new Error('Not implemented yet') }
}

/**
 * Mark user's onboarding as completed
 * Called after user completes onboarding flow or clicks skip
 */
async function markOnboardingComplete(): Promise<DatabaseResponse<boolean>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('user_settings')
      .update({ onboarding_completed: true })
      .eq('user_id', user.id)
      .select('onboarding_completed')
      .single()

    if (error) {
      console.error('Enhanced security - mark onboarding complete error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to mark onboarding complete') }
    }

    return { data: data?.onboarding_completed ?? true, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'marking onboarding complete');
    return { data: null, error: new Error(secureError) }
  }
}

// ===== EVENTS FUNCTIONS =====

async function getUserEvents(includeArchived: boolean = false): Promise<DatabaseArrayResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: [], error: new Error('Authentication required') }
    }

    let query = supabase
      .from('events')
      .select('*')
      .eq('created_by', user.id)

    // Filter archived events unless explicitly requested
    if (!includeArchived) {
      query = query.eq('is_archived', false)
    }

    const { data, error } = await query

    if (error) {
      console.error('Enhanced security - get user events error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: [], error: new Error('Unable to retrieve events') }
    }

    // Sort events: future events first (nearest first), then past events, then archived events
    const today = new Date()
    today.setHours(0, 0, 0, 0) // Reset to start of day for accurate comparison
    
    const sortedData = (data || []).sort((a: any, b: any) => {
      const aArchived = a.is_archived || false
      const bArchived = b.is_archived || false
      const aDate = new Date(a.event_date)
      const bDate = new Date(b.event_date)
      aDate.setHours(0, 0, 0, 0)
      bDate.setHours(0, 0, 0, 0)
      
      const aIsPast = aDate < today
      const bIsPast = bDate < today
      
      // Archived events always go to the bottom
      if (aArchived !== bArchived) {
        return aArchived ? 1 : -1
      }
      
      // If both archived, sort by date descending (most recent first)
      if (aArchived && bArchived) {
        return bDate.getTime() - aDate.getTime()
      }
      
      // For active events: future events before past events
      if (aIsPast !== bIsPast) {
        return aIsPast ? 1 : -1
      }
      
      // If both future: sort ascending (nearest first)
      // If both past: sort descending (most recent past event first)
      return aIsPast 
        ? bDate.getTime() - aDate.getTime() // Past events: most recent first
        : aDate.getTime() - bDate.getTime() // Future events: nearest first
    })

    return { data: sortedData, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'retrieving events');
    return { data: [], error: new Error(secureError) }
  }
}

async function createEvent(eventData: any): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('events')
      .insert([{
        name: sanitizeText(eventData.name, { maxLength: 200 }),
        event_date: sanitizeDate(eventData.eventDate),
        goal: eventData.goal ? sanitizeText(eventData.goal, { maxLength: 500 }) : null,
        created_by: user.id
      }])
      .select()
      .single()

    if (error) {
      console.error('Enhanced security - create event error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to create event') }
    }

    return { data, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'creating event');
    return { data: null, error: new Error(secureError) }
  }
}

async function updateEvent(eventId: string, eventData: any): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('events')
      .update({
        name: sanitizeText(eventData.name, { maxLength: 200 }),
        event_date: sanitizeDate(eventData.eventDate),
        goal: eventData.goal ? sanitizeText(eventData.goal, { maxLength: 500 }) : null
      })
      .eq('id', eventId)
      .eq('created_by', user.id)
      .select()
      .single()

    if (error) {
      console.error('Enhanced security - update event error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to update event') }
    }

    return { data, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'updating event');
    return { data: null, error: new Error(secureError) }
  }
}

async function deleteEvent(eventId: string): Promise<DatabaseResponse<null>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { error } = await supabase
      .from('events')
      .delete()
      .eq('id', eventId)
      .eq('created_by', user.id)

    if (error) {
      console.error('Enhanced security - delete event error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to delete event') }
    }

    return { data: null, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'deleting event');
    return { data: null, error: new Error(secureError) }
  }
}

async function archiveEvent(eventId: string): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('events')
      .update({ is_archived: true })
      .eq('id', eventId)
      .eq('created_by', user.id)
      .select()
      .single()

    if (error) {
      console.error('Enhanced security - archive event error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to archive event') }
    }

    return { data, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'archiving event');
    return { data: null, error: new Error(secureError) }
  }
}

async function unarchiveEvent(eventId: string): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('events')
      .update({ is_archived: false })
      .eq('id', eventId)
      .eq('created_by', user.id)
      .select()
      .single()

    if (error) {
      console.error('Enhanced security - unarchive event error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to unarchive event') }
    }

    return { data, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'unarchiving event');
    return { data: null, error: new Error(secureError) }
  }
}

// ===== GOALS FUNCTIONS =====

async function getUserGoals(): Promise<DatabaseArrayResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: [], error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('athlete_goals')
      .select(`
        *,
        events!inner(*)
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Enhanced security - get user goals error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: [], error: new Error('Unable to retrieve goals') }
    }

    // Calculate workouts_completed and hours_completed for each goal
    const goalsWithProgress = await Promise.all(
      (data || []).map(async (goal: any) => {
        // Get workouts for this goal's date range
        const { data: workouts, error: workoutsError } = await supabase
          .from('workouts')
          .select('duration')
          .eq('user_id', user.id)
          .gte('date', goal.created_at.split('T')[0]) // From goal creation date
          .lte('date', goal.events.event_date) // Until event date

        if (workoutsError) {
          console.error('Error fetching workouts for goal:', workoutsError)
        }

        const workoutsCompleted = workouts?.length || 0
        const totalMinutes = workouts?.reduce((sum: number, w: any) => sum + (w.duration || 0), 0) || 0
        const hoursCompleted = Math.round((totalMinutes / 60) * 10) / 10 // Round to 1 decimal

        // Calculate days remaining
        const today = new Date()
        const eventDate = new Date(goal.events.event_date)
        const daysRemaining = Math.max(0, Math.ceil((eventDate.getTime() - today.getTime()) / (24 * 60 * 60 * 1000)))

        return {
          ...goal,
          workouts_completed: workoutsCompleted,
          hours_completed: hoursCompleted,
          days_remaining: daysRemaining
        }
      })
    )

    return { data: goalsWithProgress, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'retrieving goals');
    return { data: [], error: new Error(secureError) }
  }
}

async function createGoal(eventId: string, targetWorkouts: number): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const validatedTargetWorkouts = sanitizeNumber(targetWorkouts, { min: 1, max: 365, defaultValue: 20 });

    const { data, error } = await supabase
      .from('athlete_goals')
      .insert([{
        user_id: user.id,
        event_id: eventId,
        target_workouts: validatedTargetWorkouts
      }])
      .select()
      .single()

    if (error) {
      console.error('Enhanced security - create goal error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to create goal') }
    }

    return { data, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'creating goal');
    return { data: null, error: new Error(secureError) }
  }
}

async function updateGoal(goalId: string, targetWorkouts: number): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const validatedTargetWorkouts = sanitizeNumber(targetWorkouts, { min: 1, max: 365, defaultValue: 20 });

    // Intentionally only updates target_workouts. Leaving created_at untouched matters:
    // getUserGoals() counts a goal's completed workouts by date range starting at
    // created_at, so touching that field here would silently drop credit for workouts
    // already logged against this goal.
    const { data, error } = await supabase
      .from('athlete_goals')
      .update({ target_workouts: validatedTargetWorkouts })
      .eq('id', goalId)
      .eq('user_id', user.id)
      .select()
      .single()

    if (error) {
      console.error('Enhanced security - update goal error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to update goal') }
    }

    return { data, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'updating goal');
    return { data: null, error: new Error(secureError) }
  }
}

async function deleteGoal(goalId: string): Promise<DatabaseResponse<null>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { error } = await supabase
      .from('athlete_goals')
      .delete()
      .eq('id', goalId)
      .eq('user_id', user.id)

    if (error) {
      console.error('Enhanced security - delete goal error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to delete goal') }
    }

    return { data: null, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'deleting goal');
    return { data: null, error: new Error(secureError) }
  }
}

// ===== CUSTOM WORKOUT TYPES FUNCTIONS =====

async function getUserCustomWorkoutTypes(): Promise<DatabaseArrayResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: [], error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('custom_workout_types')
      .select('*')
      .eq('user_id', user.id)
      .order('name', { ascending: true })

    if (error) {
      console.error('Enhanced security - get custom workout types error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: [], error: new Error('Unable to retrieve custom workout types') }
    }

    return { data: data || [], error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'retrieving custom workout types');
    return { data: [], error: new Error(secureError) }
  }
}

async function addCustomWorkoutType(typeName: string): Promise<DatabaseResponse<any>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const sanitizedName = sanitizeText(typeName, { maxLength: 50 });

    const { data, error } = await supabase
      .from('custom_workout_types')
      .insert([{
        user_id: user.id,
        name: sanitizedName
      }])
      .select()
      .single()

    if (error) {
      console.error('Enhanced security - add custom workout type error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to add custom workout type') }
    }

    return { data, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'adding custom workout type');
    return { data: null, error: new Error(secureError) }
  }
}

async function deleteCustomWorkoutType(typeName: string): Promise<DatabaseResponse<null>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { error } = await supabase
      .from('custom_workout_types')
      .delete()
      .eq('name', typeName)
      .eq('user_id', user.id)

    if (error) {
      console.error('Enhanced security - delete custom workout type error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to delete custom workout type') }
    }

    return { data: null, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'deleting custom workout type');
    return { data: null, error: new Error(secureError) }
  }
}

// ===== SEASONS FUNCTIONS =====
// A season is a named date range used as a lens in Trends. Workouts are never
// linked to it, so deleting a season leaves workouts untouched.

const SEASON_COLUMNS = 'id, name, start_date, end_date, created_at'

async function getUserSeasons(): Promise<DatabaseArrayResponse<Season>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: [], error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('seasons')
      .select(SEASON_COLUMNS)
      .eq('user_id', user.id)
      .order('start_date', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Enhanced security - get seasons error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: [], error: new Error('Unable to retrieve seasons') }
    }

    return { data: (data || []) as Season[], error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'retrieving seasons');
    return { data: [], error: new Error(secureError) }
  }
}

/** Cleaned fields ready to save, or the validation message for the form. */
function prepareSeason(fields: SeasonFields): { row: SeasonFields | null; message: string | null } {
  const row: SeasonFields = {
    name: cleanSeasonName(fields.name),
    start_date: fields.start_date,
    end_date: fields.end_date
  }
  const message = validateSeason(row)
  return message ? { row: null, message } : { row, message: null }
}

async function createSeason(fields: SeasonFields): Promise<DatabaseResponse<Season>> {
  try {
    const { row, message } = prepareSeason(fields)
    if (!row) {
      return { data: null, error: new Error(message || 'Invalid season') }
    }

    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('seasons')
      .insert([{ ...row, user_id: user.id }])
      .select(SEASON_COLUMNS)
      .single()

    if (error) {
      console.error('Enhanced security - create season error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to save season') }
    }

    return { data: data as Season, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'creating season');
    return { data: null, error: new Error(secureError) }
  }
}

async function updateSeason(seasonId: string, fields: SeasonFields): Promise<DatabaseResponse<Season>> {
  try {
    const { row, message } = prepareSeason(fields)
    if (!row) {
      return { data: null, error: new Error(message || 'Invalid season') }
    }

    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { data, error } = await supabase
      .from('seasons')
      .update(row)
      .eq('id', seasonId)
      .eq('user_id', user.id)
      .select(SEASON_COLUMNS)
      .single()

    if (error) {
      console.error('Enhanced security - update season error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to save season') }
    }

    return { data: data as Season, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'updating season');
    return { data: null, error: new Error(secureError) }
  }
}

async function deleteSeason(seasonId: string): Promise<DatabaseResponse<null>> {
  try {
    const { data: { user }, error: userError }: AuthResponse = await supabase.auth.getUser()
    if (userError || !user) {
      return { data: null, error: new Error('Authentication required') }
    }

    const { error } = await supabase
      .from('seasons')
      .delete()
      .eq('id', seasonId)
      .eq('user_id', user.id)

    if (error) {
      console.error('Enhanced security - delete season error:', {
        code: error.code,
        userId: user.id,
        message: error.message?.substring(0, 100)
      });
      return { data: null, error: new Error('Unable to delete season') }
    }

    return { data: null, error: null }
  } catch (err: any) {
    const secureError = formatSecureError(err, 'deleting season');
    return { data: null, error: new Error(secureError) }
  }
}

// ===== EXPORT =====

export const dbHelpers = {
  // Phase 1: Core Workout Functions
  createWorkout,
  getUserWorkouts,
  getWorkout,
  updateWorkout,
  deleteWorkout,
  // Phase 2: Statistics & Settings
  getWorkoutStats,
  getUserSettings,
  updateUserSettings,
  updateWeeklyFrequency,
  markOnboardingComplete,
  // Phase 3: Events & Goals
  getUserEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  archiveEvent,
  unarchiveEvent,
  getUserGoals,
  createGoal,
  updateGoal,
  deleteGoal,
  // Phase 4: Custom Workout Types
  getUserCustomWorkoutTypes,
  addCustomWorkoutType,
  deleteCustomWorkoutType,
  // Seasons (Activity Grid Phase 4)
  getUserSeasons,
  createSeason,
  updateSeason,
  deleteSeason,
  // Phase 5: Profile Management
  getUserProfile,
  updateUserProfile,
  getMyProfile,
  updateMyProfile,
  isUsernameAvailable,
  saveDateOfBirth,
  // Phase 6: Security & Audit
  getUserAuditHistory,
  checkSuspiciousActivity,
  // Feedback Function
  submitFeedback
}

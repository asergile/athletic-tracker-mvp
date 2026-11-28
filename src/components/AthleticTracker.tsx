import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { Plus, Calendar, Clock, Activity, User, Flag, LogOut, BarChart3 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { dbHelpers } from '../lib/security/enhanced-db-helpers';
import FeedbackButton from './FeedbackButton';
import VoiceRecorder from './VoiceRecorder';
import AfterLogPopup from './AfterLogPopup';
import { popupVariant, UploadErrorKind, uploadVoiceNote, SAVE_FAILED_MESSAGE } from '../lib/voiceNote';
import StandardNavigation from './StandardNavigation';
import ActivityGrid from './ActivityGrid';
import { getLocalDateString, parseDateParam } from '../lib/utils';

// ===== TYPESCRIPT INTERFACES =====
interface Workout {
  id: string;
  workout_type: string;
  duration: number;
  rating: number;
  date: string;
  distance?: number;
  distance_unit?: string;
  created_at: string;
  // Loaded with select('*'); used to pick the after-log popup version.
  voice_transcription?: string | null;
}

interface CurrentWorkout {
  type: string;
  duration: string;
  rating: number | null;
  date: string;
  distance: string;
  distanceUnit: string;
}

interface UserSettings {
  distance_unit_cardio: string;
  distance_unit_swimming: string;
  weekly_goal_minutes: number;
  weekly_workout_frequency: number;
}

interface RatingConfig {
  label: string;
  emoji: string;
  color: string;
}

interface RatingLabels {
  [key: number]: RatingConfig;
}

interface DistanceUnits {
  cardio: string[];
  swimming: string[];
}

type ViewType = 'log';

// Event Handler Types
type ChangeEventHandler = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
type ClickEventHandler = () => void;

// Goals & Events Interfaces
interface AppEvent {
  id: string;
  name: string;
  event_date: string;
  goal?: string | null;
  created_by: string;
  created_at: string;
}

interface Goal {
  id: string;
  user_id: string;
  event_id: string;
  target_workouts: number;
  created_at: string;
  events: AppEvent;
  workouts_completed: number;
  hours_completed: number;
  days_remaining: number;
}

interface EventFormData {
  name: string;
  eventDate: string;
  goal?: string;
}

interface GoalFormData {
  eventId: string;
  targetWorkouts: number;
}

// Component Prop Interfaces (placeholders for future sessions)
interface LogWorkoutViewProps {
  currentWorkout: CurrentWorkout;
  setCurrentWorkout: React.Dispatch<React.SetStateAction<CurrentWorkout>>;
  workoutTypes: string[];
  ratingLabels: RatingLabels;
  handleDurationChange: ChangeEventHandler;
  handleDistanceChange: ChangeEventHandler;
  handleDistanceUnitChange: ChangeEventHandler;
  handleDateChange: ChangeEventHandler;
  handleSubmit: ClickEventHandler;
  isSubmitting: boolean;
  showSuccess: boolean;
  error: string;
  setCurrentView: (view: ViewType) => void;
  workouts: Workout[];
  showDatePicker: boolean;
  distanceUnit: string;
  getDistanceUnitOptions: () => string[];
  showAddWorkoutType: boolean;
  setShowAddWorkoutType: (show: boolean) => void;
  handleAddCustomType: (type: string) => Promise<void>;
  handleShowSuccessMessage: () => React.ReactElement;
}

// ===== CONSTANTS =====
const defaultWorkoutTypes: string[] = ['Walking', 'Running', 'Swimming', 'Dryland'];

const SAVE_WORKOUT_FAILED = "Couldn't save your workout. Check your connection and try again.";

const distanceUnits: DistanceUnits = {
  cardio: ['miles', 'kilometers'],
  swimming: ['meters', 'yards']
};

const ratingLabels: RatingLabels = {
  1: { label: 'Struggled', emoji: '😤', color: 'from-red-500 to-red-600' },
  2: { label: 'Solid', emoji: '😊', color: 'from-yellow-500 to-orange-500' },
  3: { label: 'Great', emoji: '🔥', color: 'from-green-500 to-emerald-600' }
};

// ===== SUB-COMPONENTS (PLACEHOLDER - TO BE CONVERTED IN FUTURE SESSIONS) =====

// LOGWORKOUT VIEW COMPONENT - Fully Converted to TypeScript ✅
const LogWorkoutView: React.FC<LogWorkoutViewProps> = ({
  currentWorkout,
  setCurrentWorkout,
  workoutTypes,
  ratingLabels,
  handleDurationChange,
  handleDistanceChange,
  handleDistanceUnitChange,
  handleDateChange,
  handleSubmit,
  isSubmitting,
  showSuccess,
  error,
  setCurrentView,
  workouts,
  showDatePicker,
  distanceUnit,
  getDistanceUnitOptions,
  showAddWorkoutType,
  setShowAddWorkoutType,
  handleAddCustomType,
  handleShowSuccessMessage
}) => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900">
      {/* Success Animation */}
      {showSuccess && handleShowSuccessMessage()}

      {/* Header */}
      <div className="px-4 pt-12 pb-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white mb-1">Log</h1>
            <p className="text-blue-200 text-sm">Keep it going</p>
          </div>
          <StandardNavigation 
            currentPage="dashboard" 
            onNavigate={(view: string) => {
              if (view === 'log') {
                setCurrentView('log')
              } else if (view === 'goals') {
                window.location.href = '/goals'
              } else if (view === 'profile') {
                window.location.href = '/profile'
              } else if (view === 'history') {
                window.location.href = '/history'
              } else if (view === 'journal') {
                window.location.href = '/journal'
              }
            }} 
          />
        </div>

        {/* Activity Grid (replaces the weekly goal / this week / streak cards) */}
        <ActivityGrid workouts={workouts} />
      </div>

      {/* Error Message */}
      {error && (
        <div className="px-4 mb-4">
          <div className="bg-red-500 bg-opacity-10 border border-red-500 border-opacity-30 rounded-xl p-4">
            <p className="text-red-200">{error}</p>
          </div>
        </div>
      )}

      {/* Form */}
      <div className="px-4 pb-8">
        <div className="bg-white rounded-3xl p-6 shadow-2xl">
          {/* Workout Type */}
          <div className="mb-8">
            <label className="block text-gray-800 font-semibold mb-4">What did you do?</label>
            <div className="grid grid-cols-2 gap-3">
              {workoutTypes.map((type: string) => (
                <button
                  key={type}
                  onClick={() => setCurrentWorkout(prev => ({ ...prev, type }))}
                  className={`p-4 rounded-xl transition-all duration-200 ${
                    currentWorkout.type === type
                      ? 'bg-gradient-to-r from-blue-500 to-purple-600 text-white shadow-lg scale-105'
                      : 'bg-gray-50 text-gray-700 hover:bg-gray-100 hover:scale-105'
                  }`}
                >
                  <span className="font-medium">{type}</span>
                </button>
              ))}
              <button
                onClick={() => setShowAddWorkoutType(true)}
                className="p-4 rounded-xl transition-all duration-200 bg-gray-50 text-gray-700 hover:bg-gray-100 hover:scale-105 border-2 border-dashed border-gray-300"
              >
                <span className="font-medium">+ Add Activity</span>
              </button>
            </div>
            
            {/* Add Custom Workout Type Modal */}
            {showAddWorkoutType && (
              <div className="fixed inset-0 flex items-center justify-center z-50 bg-black bg-opacity-50">
                <div className="bg-white rounded-2xl p-6 m-6 w-full max-w-md">
                  <h3 className="text-xl font-bold text-gray-800 mb-4">Add Custom Activity</h3>
                  <input
                    type="text"
                    placeholder="e.g., Rowing, Basketball"
                    className="w-full p-3 border border-gray-200 rounded-lg focus:border-blue-500 focus:outline-none mb-4"
                    onKeyPress={(e: React.KeyboardEvent<HTMLInputElement>) => {
                      if (e.key === 'Enter') {
                        const target = e.target as HTMLInputElement;
                        handleAddCustomType(target.value);
                      }
                    }}
                    autoFocus
                  />
                  <div className="flex space-x-3">
                    <button
                      onClick={() => setShowAddWorkoutType(false)}
                      className="flex-1 py-3 px-4 rounded-lg bg-gray-100 text-gray-700 font-medium hover:bg-gray-200 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
                        const target = e.target as HTMLButtonElement;
                        const input = target.parentElement?.parentElement?.querySelector('input') as HTMLInputElement;
                        if (input) {
                          handleAddCustomType(input.value);
                        }
                      }}
                      className="flex-1 py-3 px-4 rounded-lg bg-gradient-to-r from-blue-500 to-purple-600 text-white font-medium hover:shadow-lg transition-all"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Duration */}
          <div className="mb-8">
            <label className="block text-gray-800 font-semibold mb-4">How long? (minutes)</label>
            <div className="relative">
              <Clock className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="text"
                value={currentWorkout.duration}
                onChange={handleDurationChange}
                placeholder="45"
                autoComplete="off"
                inputMode="numeric"
                pattern="[0-9]*"
                className="w-full pl-12 pr-4 py-4 rounded-xl border-2 border-gray-100 focus:border-blue-500 focus:outline-none text-lg transition-colors"
              />
            </div>
          </div>
          
          {/* Distance (Optional) */}
          <div className="mb-8">
            <label className="block text-gray-800 font-semibold mb-4">Distance (optional)</label>
            <div className="flex space-x-3">
              <div className="flex-1 relative">
                <input
                  type="text"
                  value={currentWorkout.distance || ''}
                  onChange={handleDistanceChange}
                  placeholder="5.2"
                  autoComplete="off"
                  inputMode="decimal"
                  className="w-full px-4 py-4 rounded-xl border-2 border-gray-100 focus:border-blue-500 focus:outline-none text-lg transition-colors"
                />
              </div>
              <div className="w-28">
                <select
                  value={currentWorkout.distanceUnit || distanceUnit}
                  onChange={handleDistanceUnitChange}
                  className="w-full px-3 py-4 rounded-xl border-2 border-gray-100 focus:border-blue-500 focus:outline-none text-lg transition-colors bg-white"
                >
                  {getDistanceUnitOptions().map((unit: string) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          
          {/* Date Picker (Conditional) */}
          {showDatePicker && (
            <div className="mb-8">
              <label className="block text-gray-800 font-semibold mb-4">Date</label>
              <div className="relative">
                <Calendar className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="date"
                  value={currentWorkout.date || ''}
                  onChange={handleDateChange}
                  className="w-full pl-12 pr-4 py-4 rounded-xl border-2 border-gray-100 focus:border-blue-500 focus:outline-none text-lg transition-colors"
                />
              </div>
            </div>
          )}

          {/* Rating */}
          <div className="mb-8">
            <label className="block text-gray-800 font-semibold mb-4">How did it go?</label>
            <div className="grid grid-cols-3 gap-4">
              {Object.entries(ratingLabels).map(([rating, config]) => (
                <button
                  key={rating}
                  onClick={() => setCurrentWorkout(prev => ({ ...prev, rating: parseInt(rating) }))}
                  className={`p-6 rounded-xl transition-all duration-200 ${
                    currentWorkout.rating === parseInt(rating)
                      ? `bg-gradient-to-r ${config.color} text-white shadow-lg scale-105`
                      : 'bg-gray-50 text-gray-700 hover:bg-gray-100 hover:scale-105'
                  }`}
                >
                  <div className="text-3xl mb-2">{config.emoji}</div>
                  <div className="font-medium">{config.label}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Submit */}
          <button
            onClick={handleSubmit}
            disabled={!currentWorkout.type || !currentWorkout.duration || !currentWorkout.rating || isSubmitting}
            className={`w-full py-4 rounded-xl font-semibold text-lg transition-all duration-200 ${
              !currentWorkout.type || !currentWorkout.duration || !currentWorkout.rating || isSubmitting
                ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                : 'bg-gradient-to-r from-blue-500 to-purple-600 text-white hover:shadow-lg hover:scale-105 active:scale-95'
            }`}
          >
            {isSubmitting ? (
              <div className="flex items-center justify-center space-x-2">
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                <span>Logging...</span>
              </div>
            ) : (
              <div className="flex items-center justify-center space-x-2">
                <Plus className="w-5 h-5" />
                <span>Log Workout</span>
              </div>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};


// ===== MAIN ATHLETIC TRACKER COMPONENT (CONVERTED TO TYPESCRIPT) =====
const AthleticTracker: React.FC = () => {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  
  // ===== STATE MANAGEMENT (FULLY TYPED) =====
  const [currentView, setCurrentView] = useState<ViewType>(() => {
    return 'log';
  });

  // Voice integration state
  const [showVoiceExpanded, setShowVoiceExpanded] = useState<boolean>(false);
  const [isVoiceUploading, setIsVoiceUploading] = useState<boolean>(false);
  const [voiceError, setVoiceError] = useState<{ kind: UploadErrorKind; message: string } | null>(null);
  // The last recording, kept so "Try again" resends the same audio.
  const lastRecordingRef = useRef<Blob | null>(null);
  const voiceUploadingRef = useRef<boolean>(false);
  // Set when the athlete closes the popup; an upload still in flight then
  // finishes quietly instead of navigating away from the Log page.
  const popupDismissedRef = useRef<boolean>(false);
  const [lastLoggedWorkoutId, setLastLoggedWorkoutId] = useState<string | null>(null);
  
  // Workout state
  const [currentWorkout, setCurrentWorkout] = useState<CurrentWorkout>({
    type: '',
    duration: '',
    rating: null,
    date: getLocalDateString(),
    distance: '',
    distanceUnit: ''
  });
  
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [workoutTypes, setWorkoutTypes] = useState<string[]>(defaultWorkoutTypes);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showSuccess, setShowSuccess] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [showLogAnother, setShowLogAnother] = useState<boolean>(false);
  
  const [showDatePicker, setShowDatePicker] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      return urlParams.get('showDatePicker') === 'true';
    }
    return false;
  });
  
  // Custom activity management state
  const [showAddWorkoutType, setShowAddWorkoutType] = useState<boolean>(false);

  // User Settings State
  const [userSettings, setUserSettings] = useState<UserSettings>({
    distance_unit_cardio: 'miles',
    distance_unit_swimming: 'meters',
    weekly_goal_minutes: 300,
    weekly_workout_frequency: 4
  });
  
  // Goals & Events State
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [isLoadingGoalsEvents, setIsLoadingGoalsEvents] = useState<boolean>(false);
  const [goalsEventsError, setGoalsEventsError] = useState<string>('');

  // Derived state
  const goalHours = Math.floor((userSettings?.weekly_goal_minutes || 300) / 60);
  const goalMinutes = (userSettings?.weekly_goal_minutes || 300) % 60;

  // ===== EFFECTS =====
  useEffect(() => {
    if (user) {
      loadUserData();
    }
  }, [user]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('view')) {
        url.searchParams.delete('view');
        window.history.replaceState({}, '', url);
      }
    }
  }, [currentView]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const shouldShowDatePicker = urlParams.get('showDatePicker') === 'true';
      setShowDatePicker(shouldShowDatePicker);
      // History's "Add workout for <date>" passes the day to pre-set. Invalid or
      // future dates are ignored, so the default stays today.
      if (shouldShowDatePicker) {
        const presetDate = parseDateParam(urlParams.get('date'), getLocalDateString());
        if (presetDate) {
          setCurrentWorkout(prev => ({ ...prev, date: presetDate }));
        }
      }
    }
  }, []);

  useEffect(() => {
    const handleUrlChange = () => {
      if (typeof window !== 'undefined') {
        const urlParams = new URLSearchParams(window.location.search);
        const viewParam = urlParams.get('view');
        if (['log', 'goals', 'profile'].includes(viewParam || '')) {
          setCurrentView(viewParam as ViewType);
        }
      }
    };

    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('urlchange', handleUrlChange);
    
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('urlchange', handleUrlChange);
    };
  }, []);

  // ===== HANDLERS (FULLY TYPED) =====
  const loadUserData = async (): Promise<void> => {
    console.log('[AthleticTracker] loadUserData called');
    try {
      const [workoutsResponse, settingsResponse, customTypesResponse, eventsResponse, goalsResponse] = await Promise.all([
        dbHelpers.getUserWorkouts(),
        dbHelpers.getUserSettings(),
        dbHelpers.getUserCustomWorkoutTypes(),
        dbHelpers.getUserEvents(),
        dbHelpers.getUserGoals()
      ]);

      console.log('[AthleticTracker] workoutsResponse:', { 
        hasData: !!workoutsResponse.data, 
        count: workoutsResponse.data?.length,
        error: workoutsResponse.error?.message 
      });

      if (workoutsResponse.data) {
        console.log('[AthleticTracker] Setting workouts state with', workoutsResponse.data.length, 'workouts');
        setWorkouts(workoutsResponse.data);
      }

      if (settingsResponse.data) {
        setUserSettings(settingsResponse.data);
      }

      if (customTypesResponse.data) {
        const customTypeNames = customTypesResponse.data.map((type: any) => type.name);
        const allTypes = [...new Set([...defaultWorkoutTypes, ...customTypeNames])];
        setWorkoutTypes(allTypes);
      }
      
      if (eventsResponse.data) {
        setEvents(eventsResponse.data);
      }
      
      if (goalsResponse.data) {
        setGoals(goalsResponse.data);
      }
    } catch (error) {
      console.error('Error loading user data:', error);
      setError('Failed to load your data. Please refresh the page.');
    }
  };

  const handleDurationChange = useCallback<ChangeEventHandler>((e) => {
    const value = e.target.value;
    if (value === '' || /^\d+$/.test(value)) {
      setCurrentWorkout(prev => ({ ...prev, duration: value }));
    }
  }, []);

  const handleDistanceChange = useCallback<ChangeEventHandler>((e) => {
    const value = e.target.value;
    if (value === '' || /^\d*\.?\d*$/.test(value)) {
      setCurrentWorkout(prev => ({ ...prev, distance: value }));
    }
  }, []);

  const handleDistanceUnitChange = useCallback<ChangeEventHandler>((e) => {
    const unit = e.target.value;
    setCurrentWorkout(prev => ({ ...prev, distanceUnit: unit }));
  }, []);

  const handleDateChange = useCallback<ChangeEventHandler>((e) => {
    setCurrentWorkout(prev => ({ ...prev, date: e.target.value }));
  }, []);

  const getDistanceUnitOptions = useCallback((): string[] => {
    const workoutType = currentWorkout.type?.toLowerCase() || '';
    if (workoutType.includes('swim')) {
      return distanceUnits.swimming;
    }
    return distanceUnits.cardio;
  }, [currentWorkout.type]);

  const distanceUnit = useMemo((): string => {
    const workoutType = currentWorkout.type?.toLowerCase() || '';
    if (workoutType.includes('swim')) {
      return userSettings?.distance_unit_swimming || 'meters';
    }
    return userSettings?.distance_unit_cardio || 'miles';
  }, [currentWorkout.type, userSettings]);

  const handleAddCustomType = useCallback(async (customType: string): Promise<void> => {
    if (!customType.trim()) {
      setShowAddWorkoutType(false);
      return;
    }

    const newType = customType.trim();
    if (workoutTypes.includes(newType)) {
      setShowAddWorkoutType(false);
      return;
    }

    try {
      const response = await dbHelpers.addCustomWorkoutType(newType);
      if (response.error) {
        console.error('Error saving custom workout type:', response.error);
        setError('Failed to save custom activity');
        return;
      }

      const updatedTypes = [...workoutTypes, newType];
      setWorkoutTypes(updatedTypes);
      setCurrentWorkout(prev => ({ ...prev, type: newType }));
      setShowAddWorkoutType(false);
    } catch (error) {
      console.error('Error saving custom workout type:', error);
      setError('Failed to save custom activity');
    }
  }, [workoutTypes]);

  const handleSubmit = useCallback(async (): Promise<void> => {
    if (!currentWorkout.type || !currentWorkout.duration || !currentWorkout.rating) {
      setError('Please fill in all required fields');
      return;
    }
    
    setIsSubmitting(true);
    setError('');
    setLastLoggedWorkoutId(null);

    try {
      const workoutData = {
        workout_type: currentWorkout.type,  // ← FIXED: Changed from 'type' to 'workout_type'
        duration: parseInt(currentWorkout.duration),
        rating: currentWorkout.rating,
        date: currentWorkout.date,
        distance: currentWorkout.distance ? parseFloat(currentWorkout.distance) : undefined,
        distance_unit: currentWorkout.distance ? (currentWorkout.distanceUnit || distanceUnit) : undefined
      };

      const workoutResponse = await dbHelpers.createWorkout(workoutData);

      // Not saved: no popup, and the form keeps everything entered.
      if (workoutResponse.error || !workoutResponse.data?.id) {
        setError(SAVE_WORKOUT_FAILED);
        return;
      }
      setLastLoggedWorkoutId(workoutResponse.data.id);

      // The workout is saved, so the popup shows even if this reload fails.
      // getUserWorkouts returns [] with an error rather than throwing, so only
      // replace the list when the reload worked.
      const updatedWorkoutsResponse = await dbHelpers.getUserWorkouts();
      if (!updatedWorkoutsResponse.error && updatedWorkoutsResponse.data) {
        setWorkouts(updatedWorkoutsResponse.data);
      }

      lastRecordingRef.current = null;
      popupDismissedRef.current = false;
      setVoiceError(null);
      setShowSuccess(true);
      setShowVoiceExpanded(false);
      setCurrentWorkout({
        type: '',
        duration: '',
        rating: null,
        date: getLocalDateString(),
        distance: '',
        distanceUnit: ''
      });
      setShowDatePicker(false);
      
    } catch (error) {
      console.error('Error submitting workout:', error);
      setError(SAVE_WORKOUT_FAILED);
    } finally {
      setIsSubmitting(false);
    }
  }, [currentWorkout, distanceUnit]);

  // Additional handlers for profile functionality
  const handleDistancePreferencesChange = useCallback(async (category: string, unit: string): Promise<void> => {
    const settingKey = category === 'cardio' ? 'distance_unit_cardio' : 'distance_unit_swimming';
    const newSettings = { ...userSettings, [settingKey]: unit };
    setUserSettings(newSettings);

    try {
      await dbHelpers.updateUserSettings({ [settingKey]: unit });
    } catch (error) {
      console.error('Error updating distance preferences:', error);
      setError('Failed to save preferences');
    }
  }, [userSettings]);

  const handleDeleteCustomActivity = useCallback(async (activityToDelete: string): Promise<void> => {
    try {
      const response = await dbHelpers.deleteCustomWorkoutType(activityToDelete);
      if (response.error) {
        console.error('Error deleting custom activity:', response.error);
        setError('Failed to delete activity');
        return;
      }
      
      const updatedTypes = workoutTypes.filter(type => type !== activityToDelete);
      setWorkoutTypes(updatedTypes);
    } catch (error) {
      console.error('Error deleting custom activity:', error);
      setError('Failed to delete activity');
    }
  }, [workoutTypes]);

  const handleAddNewActivityFromProfile = useCallback(async (newType: string, originalActivity?: string): Promise<void> => {
    if (!newType || !newType.trim()) {
      return;
    }

    const trimmedType = newType.trim();
    
    if (workoutTypes.includes(trimmedType) && trimmedType !== originalActivity) {
      setError('Activity already exists');
      return;
    }

    try {
      if (originalActivity && originalActivity !== trimmedType) {
        const deleteResponse = await dbHelpers.deleteCustomWorkoutType(originalActivity);
        if (deleteResponse.error) {
          console.error('Error deleting old activity:', deleteResponse.error);
          setError('Failed to update activity');
          return;
        }
      }
      
      if (!originalActivity || originalActivity !== trimmedType) {
        const response = await dbHelpers.addCustomWorkoutType(trimmedType);
        if (response.error) {
          console.error('Error adding/updating activity:', response.error);
          setError('Failed to save activity');
          return;
        }
      }
      
      let updatedTypes: string[];
      if (originalActivity && originalActivity !== trimmedType) {
        updatedTypes = workoutTypes.map(type => 
          type === originalActivity ? trimmedType : type
        );
      } else if (!workoutTypes.includes(trimmedType)) {
        updatedTypes = [...workoutTypes, trimmedType];
      } else {
        updatedTypes = workoutTypes;
      }
      
      setWorkoutTypes(updatedTypes);
      setError('');
    } catch (error) {
      console.error('Error adding/updating activity:', error);
      setError('Failed to save activity');
    }
  }, [workoutTypes]);

  const handleWeeklyGoalChange = useCallback(async (hours: number, minutes: number): Promise<void> => {
    const totalMinutes = hours * 60 + minutes;
    const newSettings = { ...userSettings, weekly_goal_minutes: totalMinutes };
    setUserSettings(newSettings);

    try {
      await dbHelpers.updateUserSettings({ weekly_goal_minutes: totalMinutes });
    } catch (error) {
      console.error('Error updating weekly goal:', error);
      setError('Failed to save goal');
    }
  }, [userSettings]);

  // Goals & Events handlers
  const handleEventCreate = useCallback(async (eventData: EventFormData): Promise<void> => {
    setIsLoadingGoalsEvents(true);
    setGoalsEventsError('');
    
    try {
      const response = await dbHelpers.createEvent(eventData);
      if (response.error) {
        throw new Error(response.error.message);
      }
      
      // Reload events
      const eventsResponse = await dbHelpers.getUserEvents();
      if (eventsResponse.data) {
        setEvents(eventsResponse.data);
      }
    } catch (error) {
      console.error('Error creating event:', error);
      setGoalsEventsError('Failed to create event. Please try again.');
      throw error;
    } finally {
      setIsLoadingGoalsEvents(false);
    }
  }, []);

  const handleEventUpdate = useCallback(async (eventId: string, eventData: EventFormData): Promise<void> => {
    setIsLoadingGoalsEvents(true);
    setGoalsEventsError('');
    
    try {
      const response = await dbHelpers.updateEvent(eventId, eventData);
      if (response.error) {
        throw new Error(response.error.message);
      }
      
      // Reload events
      const eventsResponse = await dbHelpers.getUserEvents();
      if (eventsResponse.data) {
        setEvents(eventsResponse.data);
      }
    } catch (error) {
      console.error('Error updating event:', error);
      setGoalsEventsError('Failed to update event. Please try again.');
      throw error;
    } finally {
      setIsLoadingGoalsEvents(false);
    }
  }, []);

  const handleEventDelete = useCallback(async (eventId: string): Promise<void> => {
    setIsLoadingGoalsEvents(true);
    setGoalsEventsError('');
    
    try {
      const response = await dbHelpers.deleteEvent(eventId);
      if (response.error) {
        throw new Error(response.error.message);
      }
      
      // Reload both events and goals (cascade delete)
      const [eventsResponse, goalsResponse] = await Promise.all([
        dbHelpers.getUserEvents(),
        dbHelpers.getUserGoals()
      ]);
      
      if (eventsResponse.data) {
        setEvents(eventsResponse.data);
      }
      
      if (goalsResponse.data) {
        setGoals(goalsResponse.data);
      }
    } catch (error) {
      console.error('Error deleting event:', error);
      setGoalsEventsError('Failed to delete event. Please try again.');
      throw error;
    } finally {
      setIsLoadingGoalsEvents(false);
    }
  }, []);

  const handleGoalCreate = useCallback(async (goalData: GoalFormData): Promise<void> => {
    setIsLoadingGoalsEvents(true);
    setGoalsEventsError('');
    
    try {
      const response = await dbHelpers.createGoal(goalData.eventId, goalData.targetWorkouts);
      if (response.error) {
        throw new Error(response.error.message);
      }
      
      // Reload goals
      const goalsResponse = await dbHelpers.getUserGoals();
      if (goalsResponse.data) {
        setGoals(goalsResponse.data);
      }
    } catch (error) {
      console.error('Error creating goal:', error);
      setGoalsEventsError('Failed to create goal. Please try again.');
      throw error;
    } finally {
      setIsLoadingGoalsEvents(false);
    }
  }, []);

  const handleGoalDelete = useCallback(async (goalId: string): Promise<void> => {
    setIsLoadingGoalsEvents(true);
    setGoalsEventsError('');
    
    try {
      const response = await dbHelpers.deleteGoal(goalId);
      if (response.error) {
        throw new Error(response.error.message);
      }
      
      // Reload goals
      const goalsResponse = await dbHelpers.getUserGoals();
      if (goalsResponse.data) {
        setGoals(goalsResponse.data);
      }
    } catch (error) {
      console.error('Error deleting goal:', error);
      setGoalsEventsError('Failed to delete goal. Please try again.');
      throw error;
    } finally {
      setIsLoadingGoalsEvents(false);
    }
  }, []);

  const handleSignOut = useCallback(async (): Promise<void> => {
    try {
      const { error } = await signOut();
      if (error) {
        console.error('Error signing out:', error);
        setError('Failed to sign out. Please try again.');
      } else {
        console.log('Successfully signed out');
      }
    } catch (error) {
      console.error('Error signing out:', error);
      setError('Failed to sign out. Please try again.');
    }
  }, [signOut]);

  // ===== After-log popup (Phase 6a: P1-P3) =====
  const variant = useMemo(() => popupVariant(workouts), [workouts]);

  const handleAddVoiceNote = useCallback((): void => {
    popupDismissedRef.current = false;
    setVoiceError(null);
    setShowVoiceExpanded(true);
  }, []);

  // "Skip this time" / "Not now": close the popup and stay on the Log page.
  const handleDismissPopup = useCallback((): void => {
    popupDismissedRef.current = true;
    lastRecordingRef.current = null;
    setVoiceError(null);
    setShowSuccess(false);
    setShowVoiceExpanded(false);
  }, []);

  const handleVoiceUpload = useCallback(async (audioBlob: Blob): Promise<void> => {
    if (!lastLoggedWorkoutId || !user || voiceUploadingRef.current) return;

    voiceUploadingRef.current = true;
    lastRecordingRef.current = audioBlob;
    setIsVoiceUploading(true);
    setVoiceError(null);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        if (!popupDismissedRef.current) setVoiceError({ kind: 'save_failed', message: SAVE_FAILED_MESSAGE });
        return;
      }

      const outcome = await uploadVoiceNote(audioBlob, 'workout-voice-note.webm', lastLoggedWorkoutId, session.access_token);
      if (popupDismissedRef.current) return;

      if (outcome.ok) {
        lastRecordingRef.current = null;
        window.location.href = `/journal?workout=${lastLoggedWorkoutId}`;
        return;
      }
      setVoiceError({ kind: outcome.kind, message: outcome.message });
      // No speech: nothing to resend; the recorder is ready to record again.
      if (outcome.kind === 'no_speech') lastRecordingRef.current = null;
    } catch {
      if (!popupDismissedRef.current) setVoiceError({ kind: 'save_failed', message: SAVE_FAILED_MESSAGE });
    } finally {
      voiceUploadingRef.current = false;
      setIsVoiceUploading(false);
    }
  }, [lastLoggedWorkoutId, user]);

  // P3 "Try again": resend the same recording.
  const handleRetryVoiceUpload = useCallback((): void => {
    if (lastRecordingRef.current) {
      handleVoiceUpload(lastRecordingRef.current);
    } else {
      setVoiceError(null);
    }
  }, [handleVoiceUpload]);

  const handleShowSuccessMessage = useCallback((): React.ReactElement => {
    return (
      <AfterLogPopup
        variant={variant}
        stage={showVoiceExpanded ? 'recording' : 'logged'}
        uploading={isVoiceUploading}
        uploadError={voiceError}
        onAddVoiceNote={handleAddVoiceNote}
        onDismiss={handleDismissPopup}
        onRetryUpload={handleRetryVoiceUpload}
        recorder={<VoiceRecorder onRecordingComplete={handleVoiceUpload} disabled={isVoiceUploading} />}
      />
    );
  }, [variant, showVoiceExpanded, isVoiceUploading, voiceError, handleAddVoiceNote, handleDismissPopup, handleRetryVoiceUpload, handleVoiceUpload]);

  // ===== RENDER =====
  // Default: Log Workout View
  return (
    <>
      <LogWorkoutView
        currentWorkout={currentWorkout}
        setCurrentWorkout={setCurrentWorkout}
        workoutTypes={workoutTypes}
        ratingLabels={ratingLabels}
        handleDurationChange={handleDurationChange}
        handleDistanceChange={handleDistanceChange}
        handleDistanceUnitChange={handleDistanceUnitChange}
        handleDateChange={handleDateChange}
        handleSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        showSuccess={showSuccess}
        error={error}
        setCurrentView={setCurrentView}
        workouts={workouts}
        showDatePicker={showDatePicker}
        distanceUnit={distanceUnit}
        getDistanceUnitOptions={getDistanceUnitOptions}
        showAddWorkoutType={showAddWorkoutType}
        setShowAddWorkoutType={setShowAddWorkoutType}
        handleAddCustomType={handleAddCustomType}
        handleShowSuccessMessage={handleShowSuccessMessage}
      />
      <FeedbackButton />
    </>
  );
};

export default AthleticTracker;
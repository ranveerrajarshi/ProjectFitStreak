import { ActivityCategory, ValidationErrors } from '../types';
import { isFutureDate, isValidCalendarDate, todayISO } from './dateUtils';

// Shared constants synced verbatim with firebase-blueprint.json & firestore.rules
export const ENTRY_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const ACTIVITY_MAX_LENGTH = 60;
export const NOTES_MAX_LENGTH = 240;
export const DISPLAY_NAME_MAX_LENGTH = 50;
export const MIN_MINUTES = 1;
export const MAX_MINUTES = 1440;
export const MIN_WEEKLY_GOAL = 15;
export const MAX_WEEKLY_GOAL = 4200;

export const ACTIVITY_CATEGORIES: ActivityCategory[] = [
  'Walking',
  'Cycling',
  'Running',
  'Sports',
  'Yoga & Mobility',
  'Strength',
  'Dance & Cardio',
  'Swimming',
  'Other',
];

export const CATEGORY_COLORS: Record<ActivityCategory, string> = {
  Walking: '#F05A3E',
  Cycling: '#2563EB',
  Running: '#DC2626',
  Sports: '#0D9488',
  'Yoga & Mobility': '#7C3AED',
  Strength: '#334155',
  'Dance & Cardio': '#D97706',
  Swimming: '#0284C7',
  Other: '#6B7280',
};

export const ACTIVITY_PRESETS: Array<{ label: string; category: ActivityCategory; defaultMinutes: number }> = [
  { label: 'Brisk Walking', category: 'Walking', defaultMinutes: 25 },
  { label: 'Cycling', category: 'Cycling', defaultMinutes: 30 },
  { label: 'Running', category: 'Running', defaultMinutes: 20 },
  { label: 'Basketball', category: 'Sports', defaultMinutes: 40 },
  { label: 'Badminton', category: 'Sports', defaultMinutes: 35 },
  { label: 'Yoga & Stretch', category: 'Yoga & Mobility', defaultMinutes: 15 },
  { label: 'Strength Training', category: 'Strength', defaultMinutes: 30 },
  { label: 'Dance Workout', category: 'Dance & Cardio', defaultMinutes: 25 },
  { label: 'Swimming', category: 'Swimming', defaultMinutes: 30 },
];

export const ENERGY_LABELS: Record<1 | 2 | 3 | 4 | 5, { label: string; short: string }> = {
  1: { label: 'Drained', short: '1' },
  2: { label: 'Low', short: '2' },
  3: { label: 'Steady', short: '3' },
  4: { label: 'Fresh', short: '4' },
  5: { label: 'Energized', short: '5' },
};

export function inferCategory(activityName: string, fallback: ActivityCategory = 'Other'): ActivityCategory {
  const lower = activityName.trim().toLowerCase();
  if (!lower) return fallback;
  if (lower.includes('walk') || lower.includes('hike') || lower.includes('step') || lower.includes('stroll')) return 'Walking';
  if (lower.includes('cycl') || lower.includes('bike') || lower.includes('spin')) return 'Cycling';
  if (lower.includes('run') || lower.includes('jog') || lower.includes('sprint')) return 'Running';
  if (lower.includes('swim') || lower.includes('pool')) return 'Swimming';
  if (lower.includes('yoga') || lower.includes('stretch') || lower.includes('pilates') || lower.includes('mobility')) return 'Yoga & Mobility';
  if (lower.includes('gym') || lower.includes('lift') || lower.includes('strength') || lower.includes('pushup') || lower.includes('squat') || lower.includes('core') || lower.includes('plank')) return 'Strength';
  if (lower.includes('dance') || lower.includes('zumba') || lower.includes('aerob') || lower.includes('jump') || lower.includes('skip') || lower.includes('cardio') || lower.includes('hiit')) return 'Dance & Cardio';
  if (lower.includes('sport') || lower.includes('basket') || lower.includes('foot') || lower.includes('soccer') || lower.includes('cricket') || lower.includes('badminton') || lower.includes('tennis') || lower.includes('volley') || lower.includes('table')) return 'Sports';
  return fallback;
}

export interface EntryDraftInput {
  date: string;
  activity: string;
  minutes: string;
  energyAfter: number | null;
  notes?: string;
}

export function validateEntryInput(input: EntryDraftInput): { valid: boolean; errors: ValidationErrors; parsedMinutes: number } {
  const errors: ValidationErrors = {};
  const today = todayISO();

  const dateTrimmed = input.date.trim();
  if (!dateTrimmed) {
    errors.date = 'Please select a date for this activity.';
  } else if (!isValidCalendarDate(dateTrimmed)) {
    errors.date = 'That calendar date does not exist. Please enter a valid date (YYYY-MM-DD).';
  } else if (isFutureDate(dateTrimmed, today)) {
    errors.date = 'Future dates are not allowed. Log activities on today or an earlier date.';
  }

  const activityTrimmed = input.activity.trim();
  if (!activityTrimmed) {
    errors.activity = 'Please enter the activity you performed.';
  } else if (activityTrimmed.length > ACTIVITY_MAX_LENGTH) {
    errors.activity = `Activity name must be ${ACTIVITY_MAX_LENGTH} characters or fewer.`;
  }

  const minutesRaw = input.minutes.trim();
  const parsedMinutes = Number(minutesRaw);
  if (!minutesRaw) {
    errors.minutes = 'Please enter active minutes.';
  } else if (!Number.isFinite(parsedMinutes) || Number.isNaN(parsedMinutes)) {
    errors.minutes = 'Active minutes must be a valid number.';
  } else if (parsedMinutes <= 0) {
    errors.minutes = 'Active minutes must be a positive number greater than 0.';
  } else if (parsedMinutes > MAX_MINUTES) {
    errors.minutes = `Single session cannot exceed ${MAX_MINUTES} minutes (24 hours).`;
  }

  if (
    input.energyAfter === null ||
    !Number.isInteger(input.energyAfter) ||
    input.energyAfter < 1 ||
    input.energyAfter > 5
  ) {
    errors.energyAfter = 'Please choose an energy rating between 1 and 5.';
  }

  if (input.notes && input.notes.trim().length > NOTES_MAX_LENGTH) {
    errors.notes = `Notes must be ${NOTES_MAX_LENGTH} characters or fewer.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    parsedMinutes: Math.round(parsedMinutes),
  };
}

export function validateWeeklyGoal(rawValue: string): { valid: boolean; error?: string; value: number } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a weekly active-minutes target.', value: 0 };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return { valid: false, error: 'Goal must be a whole number of minutes.', value: 0 };
  }
  if (num < MIN_WEEKLY_GOAL) {
    return { valid: false, error: `Goal should be at least ${MIN_WEEKLY_GOAL} minutes per week.`, value: 0 };
  }
  if (num > MAX_WEEKLY_GOAL) {
    return { valid: false, error: `Goal cannot exceed ${MAX_WEEKLY_GOAL} minutes per week.`, value: 0 };
  }
  return { valid: true, value: num };
}

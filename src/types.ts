export type ActivityCategory =
  | 'Walking'
  | 'Cycling'
  | 'Running'
  | 'Sports'
  | 'Yoga & Mobility'
  | 'Strength'
  | 'Dance & Cardio'
  | 'Swimming'
  | 'Other';

export type EntrySource = 'manual' | 'timer' | 'route';

export interface ActivityEntry {
  id: string;
  date: string; // YYYY-MM-DD (local calendar date)
  activity: string; // user-facing name (e.g., "Evening Cycling", "Badminton")
  category: ActivityCategory;
  minutes: number; // positive number (1..1440)
  energyAfter: 1 | 2 | 3 | 4 | 5;
  notes?: string;
  source: EntrySource;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export interface GoalSettings {
  weeklyGoalMinutes: number;
  displayName?: string;
}

export type AppTab = 'overview' | 'history' | 'timer' | 'explore' | 'coach';

export interface CategoryBreakdownItem {
  category: ActivityCategory;
  minutes: number;
  count: number;
  percent: number;
  color: string;
}

export interface DailyRhythmPoint {
  date: string; // YYYY-MM-DD
  shortDay: string; // e.g. "Mon"
  dateLabel: string; // e.g. "Dec 18"
  minutes: number;
  isToday: boolean;
  entryCount: number;
}

export type AlertSeverity = 'warning' | 'info' | 'success';

export interface SmartAlert {
  id: string;
  title: string;
  message: string;
  severity: AlertSeverity;
  kind: 'inactivity' | 'goal' | 'pace' | 'energy' | 'starter';
  actionLabel?: string;
  actionTab?: AppTab | 'log';
}

export interface BadgeItem {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressCurrent: number;
  progressTarget: number;
  unit: string;
}

export interface AnalyticsSummary {
  weekStartDate: string; // YYYY-MM-DD (today - 6 days)
  weekEndDate: string; // YYYY-MM-DD (today)
  weeklyTotalMinutes: number;
  activeDaysCount: number;
  weeklyEntriesCount: number;
  goalMinutes: number;
  goalRemainingMinutes: number;
  goalSurplusMinutes: number;
  goalPercent: number;
  dailyPaceNeeded: number;
  avgEnergyWeek: number | null;
  allTimeTotalMinutes: number;
  allTimeEntriesCount: number;
  currentStreakDays: number;
  longestStreakDays: number;
  daysSinceLastActivity: number | null;
  lastActivityDate: string | null;
  uniqueCategoriesCount: number;
  categoryBreakdown: CategoryBreakdownItem[];
  dailyRhythm: DailyRhythmPoint[];
  alerts: SmartAlert[];
  badges: BadgeItem[];
}

export type CoachMode = 'coach' | 'search' | 'maps';

export interface CoachSource {
  title?: string;
  url: string;
  type: 'web' | 'place';
  reviewSnippets?: string[];
}

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  mode: CoachMode;
  content: string;
  sources?: CoachSource[];
  timestamp: string;
  error?: boolean;
}

export interface ValidationErrors {
  date?: string;
  activity?: string;
  minutes?: string;
  energyAfter?: string;
  notes?: string;
  goal?: string;
}

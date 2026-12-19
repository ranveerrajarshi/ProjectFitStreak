import { ActivityCategory, ActivityEntry, EntrySource, GoalSettings } from '../types';
import { isValidCalendarDate } from './dateUtils';
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_MAX_LENGTH,
  ENTRY_ID_REGEX,
  MAX_MINUTES,
  NOTES_MAX_LENGTH,
  inferCategory,
} from './validation';

const ENTRIES_STORAGE_KEY = 'fitstreak_entries_v1';
const SETTINGS_STORAGE_KEY = 'fitstreak_settings_v1';

export const DEFAULT_SETTINGS: GoalSettings = {
  weeklyGoalMinutes: 300,
  displayName: '',
};

function sanitizeEntry(raw: unknown): ActivityEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const id = typeof obj.id === 'string' && ENTRY_ID_REGEX.test(obj.id) ? obj.id : generateEntryId();
  const date = typeof obj.date === 'string' ? obj.date.trim() : '';
  if (!isValidCalendarDate(date)) return null;

  const activity = typeof obj.activity === 'string' ? obj.activity.trim().slice(0, ACTIVITY_MAX_LENGTH) : '';
  if (!activity) return null;

  const minutes = Number(obj.minutes);
  if (!Number.isFinite(minutes) || minutes <= 0 || minutes > MAX_MINUTES) return null;

  const energyRaw = Number(obj.energyAfter);
  if (!Number.isInteger(energyRaw) || energyRaw < 1 || energyRaw > 5) return null;

  const categoryCandidate = typeof obj.category === 'string' ? (obj.category as ActivityCategory) : null;
  const category: ActivityCategory =
    categoryCandidate && ACTIVITY_CATEGORIES.includes(categoryCandidate)
      ? categoryCandidate
      : inferCategory(activity);

  const sourceCandidate = typeof obj.source === 'string' ? (obj.source as EntrySource) : 'manual';
  const source: EntrySource =
    sourceCandidate === 'manual' || sourceCandidate === 'timer' || sourceCandidate === 'route'
      ? sourceCandidate
      : 'manual';

  const notes =
    typeof obj.notes === 'string' && obj.notes.trim().length > 0
      ? obj.notes.trim().slice(0, NOTES_MAX_LENGTH)
      : undefined;

  const nowIso = new Date().toISOString();
  const createdAt = typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : nowIso;
  const updatedAt = typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : createdAt;

  return {
    id,
    date,
    activity,
    category,
    minutes: Math.round(minutes),
    energyAfter: energyRaw as 1 | 2 | 3 | 4 | 5,
    notes,
    source,
    createdAt,
    updatedAt,
  };
}

export function generateEntryId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `fs_${Date.now().toString(36)}_${rand}`;
}

export function loadEntries(): ActivityEntry[] {
  try {
    const raw = window.localStorage.getItem(ENTRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeEntry).filter((e): e is ActivityEntry => e !== null);
  } catch {
    return [];
  }
}

export function saveEntries(entries: ActivityEntry[]): void {
  try {
    window.localStorage.setItem(ENTRIES_STORAGE_KEY, JSON.stringify(entries));
  } catch (err) {
    console.error('Could not save entries to browser storage:', err);
  }
}

export function loadSettings(): GoalSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GoalSettings>;
    const goal = Number(parsed?.weeklyGoalMinutes);
    return {
      weeklyGoalMinutes:
        Number.isFinite(goal) && goal >= 15 && goal <= 4200
          ? Math.round(goal)
          : DEFAULT_SETTINGS.weeklyGoalMinutes,
      displayName:
        typeof parsed?.displayName === 'string' ? parsed.displayName.trim().slice(0, 50) : '',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GoalSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (err) {
    console.error('Could not save settings to browser storage:', err);
  }
}

function escapeCSVCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportEntriesToCSV(entries: ActivityEntry[], weeklyGoalMinutes: number): void {
  const headers = ['Date', 'Activity', 'Category', 'Minutes', 'Energy After (1-5)', 'Source', 'Notes'];
  const rows = entries.map((e) => [
    escapeCSVCell(e.date),
    escapeCSVCell(e.activity),
    escapeCSVCell(e.category),
    escapeCSVCell(e.minutes),
    escapeCSVCell(e.energyAfter),
    escapeCSVCell(e.source),
    escapeCSVCell(e.notes ?? ''),
  ]);
  const metaRow = ['', '', '', '', '', '', `Weekly Goal: ${weeklyGoalMinutes} min`];
  const csv = [headers.join(','), ...rows.map((r) => r.join(',')), '', metaRow.join(',')].join('\r\n');
  triggerDownload(csv, `fitstreak-activities-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
}

export function exportBackupJSON(entries: ActivityEntry[], settings: GoalSettings): void {
  const payload = {
    app: 'FitStreak',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings,
    entries,
  };
  triggerDownload(
    JSON.stringify(payload, null, 2),
    `fitstreak-backup-${new Date().toISOString().slice(0, 10)}.json`,
    'application/json',
  );
}

export function parseBackupJSON(rawText: string): {
  entries: ActivityEntry[];
  settings: GoalSettings | null;
} {
  const parsed = JSON.parse(rawText) as {
    entries?: unknown;
    settings?: Partial<GoalSettings>;
  };

  if (!parsed || !Array.isArray(parsed.entries)) {
    throw new Error('Backup file must contain an "entries" array.');
  }

  const validEntries = parsed.entries
    .map(sanitizeEntry)
    .filter((e): e is ActivityEntry => e !== null);

  let validSettings: GoalSettings | null = null;
  if (parsed.settings && Number.isFinite(Number(parsed.settings.weeklyGoalMinutes))) {
    const goal = Math.round(Number(parsed.settings.weeklyGoalMinutes));
    if (goal >= 15 && goal <= 4200) {
      validSettings = {
        weeklyGoalMinutes: goal,
        displayName:
          typeof parsed.settings.displayName === 'string'
            ? parsed.settings.displayName.trim().slice(0, 50)
            : '',
      };
    }
  }

  return { entries: validEntries, settings: validSettings };
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

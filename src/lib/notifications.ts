import { AnalyticsSummary } from '../types';

export interface NotificationPrefs {
  enabled: boolean;
  dailyReminderTime: string; // HH:MM (24-hour local time)
  notifyOnGoalReached: boolean;
  lastSentDate: string | null; // YYYY-MM-DD
}

const PREFS_STORAGE_KEY = 'fitstreak_notifications_v1';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  dailyReminderTime: '18:00',
  notifyOnGoalReached: true,
  lastSentDate: null,
};

export function supportsBrowserNotifications(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserPermissionState(): NotificationPermission | 'unsupported' {
  if (!supportsBrowserNotifications()) return 'unsupported';
  return Notification.permission;
}

export function loadNotificationPrefs(): NotificationPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    const timeValid =
      typeof parsed.dailyReminderTime === 'string' &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(parsed.dailyReminderTime);
    return {
      enabled: Boolean(parsed.enabled),
      dailyReminderTime: timeValid
        ? parsed.dailyReminderTime!
        : DEFAULT_NOTIFICATION_PREFS.dailyReminderTime,
      notifyOnGoalReached:
        typeof parsed.notifyOnGoalReached === 'boolean'
          ? parsed.notifyOnGoalReached
          : DEFAULT_NOTIFICATION_PREFS.notifyOnGoalReached,
      lastSentDate:
        typeof parsed.lastSentDate === 'string' && parsed.lastSentDate
          ? parsed.lastSentDate
          : null,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch (err) {
    console.error('Could not save notification preferences:', err);
  }
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!supportsBrowserNotifications()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export interface ReminderPayload {
  title: string;
  body: string;
  tag: string;
}

/**
 * Generates the exact IAIB 2026 smart-alert notification text from live activity data.
 */
export function buildReminderPayload(analytics: AnalyticsSummary): ReminderPayload {
  if (analytics.allTimeEntriesCount === 0) {
    return {
      title: 'FitStreak — Ready to move?',
      body: `You're ${analytics.goalMinutes} minutes short of this week's goal. Log your first activity to start your streak!`,
      tag: 'fitstreak-starter',
    };
  }

  if (analytics.daysSinceLastActivity !== null && analytics.daysSinceLastActivity >= 3) {
    return {
      title: 'FitStreak Reminder',
      body: `No activity logged for ${analytics.daysSinceLastActivity} days. Time to move!`,
      tag: 'fitstreak-inactivity',
    };
  }

  if (analytics.goalRemainingMinutes > 0) {
    return {
      title: 'FitStreak Weekly Goal',
      body: `You're ${analytics.goalRemainingMinutes} minutes short of this week's goal.`,
      tag: 'fitstreak-goal',
    };
  }

  return {
    title: 'FitStreak Goal Reached',
    body:
      analytics.goalSurplusMinutes > 0
        ? `Target crushed! You're ${analytics.goalSurplusMinutes} minutes above your ${analytics.goalMinutes}-minute weekly goal.`
        : `Awesome work! You hit your ${analytics.goalMinutes}-minute weekly goal.`,
    tag: 'fitstreak-goal-met',
  };
}

/**
 * Safely dispatches an OS/browser Notification when permission is granted.
 * Returns true if delivered to the browser Notification API, false if unavailable/blocked.
 */
export function sendBrowserNotification(payload: ReminderPayload): boolean {
  if (!supportsBrowserNotifications() || Notification.permission !== 'granted') {
    return false;
  }
  try {
    new Notification(payload.title, {
      body: payload.body,
      tag: payload.tag,
    });
    return true;
  } catch {
    return false;
  }
}

export function currentLocalHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

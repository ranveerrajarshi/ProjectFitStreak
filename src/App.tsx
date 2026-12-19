import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { Undo2, X } from 'lucide-react';
import {
  ActivityCategory,
  ActivityEntry,
  AppTab,
  EntrySource,
  GoalSettings,
} from './types';
import {
  generateEntryId,
  loadEntries,
  loadSettings,
  saveEntries,
  saveSettings,
} from './lib/storage';
import { computeAnalytics } from './lib/analytics';
import { todayISO } from './lib/dateUtils';
import {
  NotificationPrefs,
  buildReminderPayload,
  currentLocalHHMM,
  loadNotificationPrefs,
  requestBrowserNotificationPermission,
  saveNotificationPrefs,
  sendBrowserNotification,
  supportsBrowserNotifications,
} from './lib/notifications';
import {
  AccentId,
  ThemePreferences,
  applyThemeToDocument,
  getAccentOption,
  loadThemePrefs,
  saveThemePrefs,
} from './lib/theme';
import { subscribeToAuth } from './lib/firebase';
import { Sidebar } from './components/Sidebar';
import { OverviewView } from './components/OverviewView';
import { HistoryView } from './components/HistoryView';
import { TimerView } from './components/TimerView';
import { ExploreMapView } from './components/ExploreMapView';
import { CoachView } from './components/CoachView';
import { EntryModal, EntryModalPrefill } from './components/EntryModal';
import { ConfirmModal } from './components/ConfirmModal';
import { SyncExportModal } from './components/SyncExportModal';

interface ToastState {
  message: string;
  undoEntry?: ActivityEntry;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [entries, setEntries] = useState<ActivityEntry[]>(() => loadEntries());
  const [settings, setSettings] = useState<GoalSettings>(() => loadSettings());

  // Theme & Layout preferences
  const [themePrefs, setThemePrefs] = useState<ThemePreferences>(() => loadThemePrefs());

  // Modals
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ActivityEntry | null>(null);
  const [entryPrefill, setEntryPrefill] = useState<EntryModalPrefill | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ActivityEntry | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  // Optional Google Auth state (never gates app usage!)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasWorkspaceToken, setHasWorkspaceToken] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<ToastState | null>(null);

  // Optional browser notification preferences
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(() =>
    loadNotificationPrefs(),
  );
  const prevGoalReachedRef = useRef<boolean | null>(null);

  // Top-level Google Maps quota defense banner (Demo/GHP key)
  const [mapsQuotaHit, setMapsQuotaHit] = useState(false);

  const activeAccent = getAccentOption(themePrefs.accent);

  // Sync theme & accent to <html> and persist
  useEffect(() => {
    applyThemeToDocument(themePrefs.mode, themePrefs.accent);
    saveThemePrefs(themePrefs);
  }, [themePrefs]);

  // Global keyboard shortcuts: "L" opens Log Activity, "Escape" closes modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingDelete) {
          setPendingDelete(null);
        } else if (entryModalOpen) {
          setEntryModalOpen(false);
        } else if (syncModalOpen) {
          setSyncModalOpen(false);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (
        !isTyping &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        (e.key === 'l' || e.key === 'L') &&
        !entryModalOpen &&
        !syncModalOpen &&
        !pendingDelete
      ) {
        e.preventDefault();
        setEditingEntry(null);
        setEntryPrefill(null);
        setEntryModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entryModalOpen, syncModalOpen, pendingDelete]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaHit(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    saveEntries(entries);
  }, [entries]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveNotificationPrefs(notificationPrefs);
  }, [notificationPrefs]);

  useEffect(() => {
    const unsub = subscribeToAuth((user, hasToken) => {
      setGoogleUser(user);
      setHasWorkspaceToken(hasToken);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.undoEntry ? 6000 : 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const analytics = useMemo(
    () => computeAnalytics(entries, settings.weeklyGoalMinutes),
    [entries, settings.weeklyGoalMinutes],
  );

  // Daily reminder scheduler (checks every 30s while app tab is open)
  useEffect(() => {
    if (!notificationPrefs.enabled) return;

    const checkAndFire = () => {
      const today = todayISO();
      if (notificationPrefs.lastSentDate === today) return;
      const nowHHMM = currentLocalHHMM();
      if (nowHHMM >= notificationPrefs.dailyReminderTime) {
        const payload = buildReminderPayload(analytics);
        sendBrowserNotification(payload);
        setToast({ message: `${payload.title}: ${payload.body}` });
        setNotificationPrefs((prev) => ({ ...prev, lastSentDate: today }));
      }
    };

    checkAndFire();
    const id = window.setInterval(checkAndFire, 30_000);
    return () => window.clearInterval(id);
  }, [
    notificationPrefs.enabled,
    notificationPrefs.dailyReminderTime,
    notificationPrefs.lastSentDate,
    analytics,
  ]);

  // Celebratory notification when crossing 100% of weekly goal
  useEffect(() => {
    const goalReachedNow = analytics.goalPercent >= 100;
    if (
      prevGoalReachedRef.current === false &&
      goalReachedNow &&
      notificationPrefs.enabled &&
      notificationPrefs.notifyOnGoalReached
    ) {
      const payload = buildReminderPayload(analytics);
      sendBrowserNotification(payload);
      setToast({ message: payload.body });
    }
    prevGoalReachedRef.current = goalReachedNow;
  }, [
    analytics,
    notificationPrefs.enabled,
    notificationPrefs.notifyOnGoalReached,
  ]);

  const handleToggleThemeMode = () => {
    setThemePrefs((prev) => ({
      ...prev,
      mode: prev.mode === 'dark' ? 'light' : 'dark',
    }));
  };

  const handleSelectAccent = (accent: AccentId) => {
    setThemePrefs((prev) => ({ ...prev, accent }));
  };

  const handleToggleSidebar = () => {
    setThemePrefs((prev) => ({ ...prev, sidebarCollapsed: !prev.sidebarCollapsed }));
  };

  const handleToggleNotifications = async () => {
    if (notificationPrefs.enabled) {
      setNotificationPrefs((prev) => ({ ...prev, enabled: false }));
      setToast({ message: 'Browser reminder notifications turned off.' });
      return;
    }

    if (!supportsBrowserNotifications()) {
      setToast({
        message: 'Browser pop-up notifications are not supported here; in-app smart alerts remain active.',
      });
      return;
    }

    const permission = await requestBrowserNotificationPermission();
    if (permission === 'granted') {
      const today = todayISO();
      const pastDailyTime = currentLocalHHMM() >= notificationPrefs.dailyReminderTime;
      setNotificationPrefs((prev) => ({
        ...prev,
        enabled: true,
        lastSentDate: pastDailyTime ? today : prev.lastSentDate,
      }));
      const payload = buildReminderPayload(analytics);
      sendBrowserNotification({
        title: 'FitStreak Reminders Enabled',
        body: payload.body,
        tag: 'fitstreak-enabled',
      });
      setToast({ message: 'Browser notifications enabled!' });
    } else if (permission === 'denied') {
      setNotificationPrefs((prev) => ({ ...prev, enabled: false }));
      setToast({
        message: 'Notifications are blocked in your browser settings. In-app alerts remain active.',
      });
    } else {
      setToast({ message: 'Notification permission was dismissed.' });
    }
  };

  const handleUpdateReminderTime = (timeHHMM: string) => {
    setNotificationPrefs((prev) => ({
      ...prev,
      dailyReminderTime: timeHHMM,
      lastSentDate: null,
    }));
  };

  const handleToggleGoalNotification = (enabled: boolean) => {
    setNotificationPrefs((prev) => ({ ...prev, notifyOnGoalReached: enabled }));
  };

  const handleSendTestNotification = () => {
    const payload = buildReminderPayload(analytics);
    const delivered = sendBrowserNotification(payload);
    if (delivered) {
      setToast({ message: `Test notification sent: "${payload.body}"` });
    } else {
      setToast({ message: `Alert preview: ${payload.body}` });
    }
  };

  const openNewEntry = (prefill: EntryModalPrefill | null = null) => {
    setEditingEntry(null);
    setEntryPrefill(prefill);
    setEntryModalOpen(true);
  };

  const openEditEntry = (entry: ActivityEntry) => {
    setEditingEntry(entry);
    setEntryPrefill(null);
    setEntryModalOpen(true);
  };

  const handleSaveEntry = (data: {
    id?: string;
    date: string;
    activity: string;
    category: ActivityCategory;
    minutes: number;
    energyAfter: 1 | 2 | 3 | 4 | 5;
    notes?: string;
    source: EntrySource;
  }) => {
    const nowIso = new Date().toISOString();
    if (data.id) {
      setEntries((prev) =>
        prev.map((item) =>
          item.id === data.id
            ? {
                ...item,
                date: data.date,
                activity: data.activity,
                category: data.category,
                minutes: data.minutes,
                energyAfter: data.energyAfter,
                notes: data.notes,
                source: data.source,
                updatedAt: nowIso,
              }
            : item,
        ),
      );
      setToast({ message: `Updated "${data.activity}".` });
    } else {
      const nextEntry: ActivityEntry = {
        id: generateEntryId(),
        date: data.date,
        activity: data.activity,
        category: data.category,
        minutes: data.minutes,
        energyAfter: data.energyAfter,
        notes: data.notes,
        source: data.source,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setEntries((prev) => [nextEntry, ...prev]);
      setToast({ message: `Logged ${data.minutes} min of ${data.activity}.` });
    }
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const removed = pendingDelete;
    setEntries((prev) => prev.filter((item) => item.id !== removed.id));
    setPendingDelete(null);
    setToast({
      message: `Deleted "${removed.activity}".`,
      undoEntry: removed,
    });
  };

  const handleUndoDelete = () => {
    if (!toast?.undoEntry) return;
    const restored = toast.undoEntry;
    setEntries((prev) => [restored, ...prev]);
    setToast({ message: `Restored "${restored.activity}".` });
  };

  const handleUpdateGoal = (newGoalMinutes: number) => {
    setSettings((prev) => ({ ...prev, weeklyGoalMinutes: newGoalMinutes }));
    setToast({ message: `Weekly goal updated to ${newGoalMinutes} minutes.` });
  };

  const handleMergeEntries = (
    incoming: ActivityEntry[],
    incomingSettings?: GoalSettings | null,
  ) => {
    setEntries((prev) => {
      const byId: Record<string, ActivityEntry> = {};
      for (const item of prev) byId[item.id] = item;
      for (const item of incoming) {
        const existing = byId[item.id];
        if (!existing || item.updatedAt >= existing.updatedAt) {
          byId[item.id] = item;
        }
      }
      return Object.values(byId);
    });
    if (incomingSettings) {
      setSettings((prev) => ({
        ...prev,
        weeklyGoalMinutes: incomingSettings.weeklyGoalMinutes,
        displayName: incomingSettings.displayName ?? prev.displayName,
      }));
    }
  };

  return (
    <div className="min-h-screen bg-[var(--fs-canvas)] text-[var(--fs-ink)] flex flex-col transition-colors duration-200">
      {/* Top-level Google Maps quota defense banner (Demo/GHP Key Case A) */}
      {mapsQuotaHit && (
        <div
          className={`bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm transition-[margin-left] duration-250 ${
            themePrefs.sidebarCollapsed ? 'md:ml-[76px]' : 'md:ml-[256px]'
          }`}
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold hover:opacity-80"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenLogModal={() => openNewEntry(null)}
        onOpenSync={() => setSyncModalOpen(true)}
        analytics={analytics}
        themeMode={themePrefs.mode}
        onToggleThemeMode={handleToggleThemeMode}
        accent={themePrefs.accent}
        onSelectAccent={handleSelectAccent}
        collapsed={themePrefs.sidebarCollapsed}
        onToggleCollapsed={handleToggleSidebar}
        userDisplayName={googleUser?.displayName}
        userEmail={googleUser?.email}
      />

      <div
        className={`flex-1 flex flex-col transition-[margin-left] duration-250 ease-out ${
          themePrefs.sidebarCollapsed ? 'md:ml-[76px]' : 'md:ml-[256px]'
        }`}
      >
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-7 pt-6 md:pt-8 pb-24 md:pb-12">
          <div key={activeTab} className="animate-view-enter">
            {activeTab === 'overview' && (
              <OverviewView
                analytics={analytics}
                entries={entries}
                onUpdateGoal={handleUpdateGoal}
                onOpenLogModal={() => openNewEntry(null)}
                onQuickLog={(prefill) => openNewEntry(prefill)}
                onNavigate={setActiveTab}
                onOpenSync={() => setSyncModalOpen(true)}
                isSignedIn={Boolean(googleUser)}
                accentColor={activeAccent.swatch}
                themeMode={themePrefs.mode}
                notificationPrefs={notificationPrefs}
                onToggleNotifications={() => void handleToggleNotifications()}
                onUpdateReminderTime={handleUpdateReminderTime}
                onToggleGoalNotification={handleToggleGoalNotification}
                onSendTestNotification={handleSendTestNotification}
              />
            )}

            {activeTab === 'history' && (
              <HistoryView
                entries={entries}
                weeklyGoalMinutes={settings.weeklyGoalMinutes}
                onEdit={openEditEntry}
                onDeleteRequest={setPendingDelete}
                onOpenLogModal={() => openNewEntry(null)}
                onOpenSync={() => setSyncModalOpen(true)}
              />
            )}

            {activeTab === 'timer' && (
              <TimerView
                accentColor={activeAccent.swatch}
                onLogSession={(prefill) => {
                  openNewEntry(prefill);
                }}
              />
            )}

            {activeTab === 'explore' && (
              <ExploreMapView
                accentColor={activeAccent.swatch}
                onLogRoute={(prefill) => {
                  openNewEntry(prefill);
                }}
              />
            )}

            {activeTab === 'coach' && <CoachView analytics={analytics} entries={entries} />}
          </div>
        </main>

        <footer className="hidden md:block border-t border-[var(--fs-border)] bg-[var(--fs-surface)]/70 transition-colors">
          <div className="max-w-6xl mx-auto px-7 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--fs-muted)]">
            <span>FitStreak — Student Fitness &amp; Activity Tracker</span>
            <div className="flex items-center gap-5">
              <span className="text-[var(--fs-faint)]">
                Press <kbd className="font-mono px-1.5 py-0.5 rounded border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] text-[var(--fs-ink)]">L</kbd> to log activity
              </span>
              <button
                type="button"
                onClick={() => setSyncModalOpen(true)}
                className="hover:text-[var(--fs-ink)] transition-colors cursor-pointer"
              >
                Backup &amp; Sync
              </button>
              <a
                href="https://maps.google.com/help/terms_maps/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[var(--fs-ink)] transition-colors"
              >
                Google Maps Terms
              </a>
            </div>
          </div>
        </footer>
      </div>

      {/* Modals */}
      <EntryModal
        open={entryModalOpen}
        editingEntry={editingEntry}
        prefill={entryPrefill}
        onClose={() => setEntryModalOpen(false)}
        onSave={handleSaveEntry}
      />

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete activity entry?"
        description={
          pendingDelete
            ? `Remove "${pendingDelete.activity}" (${pendingDelete.minutes} min on ${pendingDelete.date})? Your dashboard totals, charts, streaks, and alerts will update immediately.`
            : ''
        }
        confirmLabel="Delete Entry"
        tone="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <SyncExportModal
        open={syncModalOpen}
        entries={entries}
        settings={settings}
        user={googleUser}
        hasWorkspaceToken={hasWorkspaceToken}
        onClose={() => setSyncModalOpen(false)}
        onMergeEntries={handleMergeEntries}
      />

      {/* Toast Notification with Undo */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[72px] md:bottom-6 left-1/2 z-50 max-w-[92vw] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-xl px-4 py-3 shadow-2xl flex items-center gap-3 text-sm animate-toast-in"
        >
          <span className="truncate font-medium">{toast.message}</span>
          {toast.undoEntry && (
            <button
              type="button"
              onClick={handleUndoDelete}
              className="inline-flex items-center gap-1 font-semibold shrink-0 cursor-pointer hover:opacity-80"
              style={{ color: themePrefs.mode === 'dark' ? activeAccent.hover : '#FF9B87' }}
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

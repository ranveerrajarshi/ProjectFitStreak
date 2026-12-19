import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bell,
  BellOff,
  Bike,
  Check,
  CheckCircle2,
  Cloud,
  Flame,
  Footprints,
  Info,
  MapPin,
  Pencil,
  Plus,
  Send,
  Timer,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ActivityCategory, ActivityEntry, AnalyticsSummary, AppTab, SmartAlert } from '../types';
import { validateWeeklyGoal } from '../lib/validation';
import { addDaysISO, formatCompactDate, todayISO } from '../lib/dateUtils';
import {
  NotificationPrefs,
  buildReminderPayload,
  getBrowserPermissionState,
} from '../lib/notifications';
import { EntryModalPrefill } from './EntryModal';
import { ThemeMode } from '../lib/theme';

interface OverviewViewProps {
  analytics: AnalyticsSummary;
  entries: ActivityEntry[];
  onUpdateGoal: (newGoalMinutes: number) => void;
  onOpenLogModal: () => void;
  onQuickLog: (prefill: EntryModalPrefill) => void;
  onNavigate: (tab: AppTab) => void;
  onOpenSync: () => void;
  isSignedIn: boolean;
  accentColor: string;
  themeMode: ThemeMode;
  notificationPrefs: NotificationPrefs;
  onToggleNotifications: () => void;
  onUpdateReminderTime: (timeHHMM: string) => void;
  onToggleGoalNotification: (enabled: boolean) => void;
  onSendTestNotification: () => void;
}

const QUICK_STARTS: Array<{
  label: string;
  activity: string;
  category: ActivityCategory;
  minutes: number;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { label: '10m Walk', activity: 'Brisk Walk', category: 'Walking', minutes: 10, icon: Footprints },
  { label: '20m Cycle', activity: 'Evening Cycling', category: 'Cycling', minutes: 20, icon: Bike },
  { label: '15m Stretch', activity: 'Mobility & Stretch', category: 'Yoga & Mobility', minutes: 15, icon: Zap },
  { label: '30m Sport', activity: 'Outdoor Sports', category: 'Sports', minutes: 30, icon: Trophy },
];

const ALERT_STYLES: Record<
  SmartAlert['severity'],
  { bg: string; border: string; iconColor: string; labelColor: string; icon: React.ComponentType<{ className?: string }> }
> = {
  warning: {
    bg: 'bg-amber-50 dark:bg-amber-950/35',
    border: 'border-amber-200 dark:border-amber-800/60',
    iconColor: 'text-amber-700 dark:text-amber-400',
    labelColor: 'text-amber-900 dark:text-amber-200',
    icon: AlertTriangle,
  },
  info: {
    bg: 'bg-slate-50 dark:bg-slate-800/45',
    border: 'border-slate-200 dark:border-slate-700/70',
    iconColor: 'text-slate-600 dark:text-slate-300',
    labelColor: 'text-slate-900 dark:text-slate-100',
    icon: Info,
  },
  success: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/35',
    border: 'border-emerald-200 dark:border-emerald-800/60',
    iconColor: 'text-emerald-700 dark:text-emerald-400',
    labelColor: 'text-emerald-900 dark:text-emerald-200',
    icon: CheckCircle2,
  },
};

export const OverviewView: React.FC<OverviewViewProps> = ({
  analytics,
  entries,
  onUpdateGoal,
  onOpenLogModal,
  onQuickLog,
  onNavigate,
  onOpenSync,
  isSignedIn,
  accentColor,
  themeMode,
  notificationPrefs,
  onToggleNotifications,
  onUpdateReminderTime,
  onToggleGoalNotification,
  onSendTestNotification,
}) => {
  const [chartView, setChartView] = useState<'bar' | 'donut'>('bar');
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(analytics.goalMinutes));
  const [goalError, setGoalError] = useState<string | null>(null);
  const [trackImageFailed, setTrackImageFailed] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);

  const isEmpty = analytics.allTimeEntriesCount === 0;
  const dailyPaceReference = Math.round(analytics.goalMinutes / 7);
  const unlockedBadgesCount = analytics.badges.filter((b) => b.unlocked).length;
  const permissionState = getBrowserPermissionState();
  const nextNotificationPreview = buildReminderPayload(analytics);
  const isDark = themeMode === 'dark';

  // Ring geometry for Weekly Goal card
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(1, analytics.goalPercent / 100));

  // Build real 28-day consistency heatmap (zero fake data)
  const heatmapDays = useMemo(() => {
    const minutesByDate: Record<string, number> = {};
    for (const e of entries) {
      minutesByDate[e.date] = (minutesByDate[e.date] ?? 0) + e.minutes;
    }
    const today = todayISO();
    const list: Array<{ date: string; minutes: number; label: string; isToday: boolean }> = [];
    for (let i = 27; i >= 0; i--) {
      const iso = addDaysISO(today, -i);
      list.push({
        date: iso,
        minutes: minutesByDate[iso] ?? 0,
        label: formatCompactDate(iso),
        isToday: i === 0,
      });
    }
    return list;
  }, [entries]);

  const activeIn28Days = useMemo(
    () => heatmapDays.filter((d) => d.minutes > 0).length,
    [heatmapDays],
  );

  // Motivating headline based strictly on real progress
  const momentumSubtitle =
    analytics.goalPercent >= 100
      ? `Target crushed! You logged ${analytics.weeklyTotalMinutes} active minutes in the last 7 days.`
      : analytics.currentStreakDays >= 3
        ? `${analytics.currentStreakDays}-day streak running strong — keep your rhythm going today.`
        : analytics.goalRemainingMinutes > 0
          ? `${analytics.goalRemainingMinutes} minutes left to unlock your ${analytics.goalMinutes}-minute weekly target.`
          : 'Every session counts toward a stronger week.';

  const tooltipStyle = {
    backgroundColor: isDark ? '#121824' : '#FFFFFF',
    border: `1px solid ${isDark ? '#232D3F' : '#E5E9F0'}`,
    borderRadius: '10px',
    fontSize: '12px',
    color: isDark ? '#F1F5F9' : '#0F172A',
    boxShadow: isDark ? '0 10px 25px rgba(0,0,0,0.45)' : '0 8px 20px rgba(15,23,42,0.08)',
  };

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateWeeklyGoal(goalDraft);
    if (!res.valid) {
      setGoalError(res.error ?? 'Invalid goal');
      return;
    }
    onUpdateGoal(res.value);
    setEditingGoal(false);
    setGoalError(null);
  };

  return (
    <div className="space-y-7">
      {/* Zero-Data First-Open Hero vs Populated Motivational Header */}
      {isEmpty ? (
        <section className="fs-card animate-stagger-1 grid grid-cols-1 lg:grid-cols-12 items-stretch rounded-2xl overflow-hidden">
          <div className="lg:col-span-7 p-7 md:p-10 flex flex-col justify-center">
            <p className="text-xs font-medium text-[var(--fs-muted)] mb-3">
              Student activity tracker · Saved in your browser · No login needed
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-[var(--fs-ink)] tracking-tight leading-[1.08] text-balance mb-4">
              Let&apos;s start your journey
            </h1>
            <p className="text-base text-[var(--fs-muted)] leading-relaxed max-w-lg mb-6">
              Small daily moves build unstoppable momentum. Log your first walk, cycle, stretch, or sport session to light up your 7-day charts, consistency grid, streak badges, and live smart alerts.
            </p>
            <div className="flex flex-wrap items-center gap-3 mb-7">
              <button
                type="button"
                onClick={onOpenLogModal}
                className="fs-btn-accent inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Log Your First Activity
              </button>
              <button
                type="button"
                onClick={() => onNavigate('timer')}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:bg-[var(--fs-surface-alt)] text-[var(--fs-ink)] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Timer className="w-4 h-4 text-[var(--fs-accent)]" />
                Start Timer
              </button>
            </div>

            {/* 1-Tap Quick-Start Launchers */}
            <div className="pt-5 border-t border-[var(--fs-border-subtle)]">
              <p className="text-xs font-medium text-[var(--fs-faint)] mb-2.5">
                Quick-start ideas (opens log prefilled)
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_STARTS.map((qs) => {
                  const Icon = qs.icon;
                  return (
                    <button
                      key={qs.label}
                      type="button"
                      onClick={() =>
                        onQuickLog({
                          activity: qs.activity,
                          category: qs.category,
                          minutes: qs.minutes,
                          source: 'manual',
                        })
                      }
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] hover:bg-[var(--fs-accent-soft)] hover:text-[var(--fs-accent-text)] text-xs font-semibold text-[var(--fs-ink)] transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Icon className="w-3.5 h-3.5 text-[var(--fs-accent)]" />
                      {qs.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-[340px] bg-gradient-to-br from-[var(--fs-accent-soft)] via-[var(--fs-surface-alt)] to-emerald-500/10 overflow-hidden">
            {!trackImageFailed && (
              <img
                src="/src/assets/images/hero_journey_track_1797663742063.jpg"
                alt="Sunlit running track curving past green park trees"
                referrerPolicy="no-referrer"
                onError={() => setTrackImageFailed(true)}
                className="w-full h-full object-cover transition-transform duration-700 hover:scale-[1.03]"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent pointer-events-none" />
            <div className="absolute bottom-5 left-5 right-5 text-white">
              <p className="text-xs font-medium text-white/85">Your starting target</p>
              <p className="font-display text-2xl font-bold tracking-tight mt-0.5 tabular-nums">
                {analytics.goalMinutes} active min / week
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section className="animate-stagger-1 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[var(--fs-muted)] mb-1">
              Last 7 days · {formatCompactDate(analytics.weekStartDate)} – {formatCompactDate(analytics.weekEndDate)}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fs-ink)] tracking-tight text-balance">
              {analytics.goalPercent >= 100
                ? 'Weekly target unlocked'
                : analytics.currentStreakDays >= 3
                  ? `${analytics.currentStreakDays} days in a row`
                  : 'Keep moving forward'}
            </h1>
            <p className="text-sm text-[var(--fs-muted)] mt-1">{momentumSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('timer')}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:border-[var(--fs-accent-border)] text-xs font-semibold text-[var(--fs-ink)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Timer className="w-3.5 h-3.5 text-[var(--fs-accent)]" />
              Timer
            </button>
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:border-[var(--fs-accent-border)] text-xs font-semibold text-[var(--fs-ink)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5 text-[var(--fs-accent)]" />
              Routes
            </button>
            <button
              type="button"
              onClick={onOpenSync}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:bg-[var(--fs-surface-alt)] text-xs font-semibold text-[var(--fs-ink)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Cloud className="w-3.5 h-3.5 text-[var(--fs-muted)]" />
              {isSignedIn ? 'Cloud Sync' : 'Backup'}
            </button>
          </div>
        </section>
      )}

      {/* Weekly Goal Hero Progress Card (F5) with Animated SVG Ring */}
      <section className="fs-card animate-stagger-2 rounded-2xl p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center gap-6">
          {/* Circular Animated Progress Ring */}
          <div className="relative w-[112px] h-[112px] shrink-0 self-center md:self-auto flex items-center justify-center">
            <svg className="w-[112px] h-[112px] -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
              <circle
                cx="56"
                cy="56"
                r={ringRadius}
                fill="none"
                stroke={isDark ? '#1E2738' : '#EEF2F6'}
                strokeWidth="10"
              />
              <circle
                cx="56"
                cy="56"
                r={ringRadius}
                fill="none"
                stroke={analytics.goalPercent >= 100 ? '#10B981' : accentColor}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-xl font-bold text-[var(--fs-ink)] tabular-nums leading-none">
                {analytics.goalPercent}%
              </span>
              <span className="text-[10px] font-medium text-[var(--fs-muted)] mt-1">
                of goal
              </span>
            </div>
          </div>

          {/* Right side: Linear bar, numbers & goal edit */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
              <div>
                <p className="text-xs font-medium text-[var(--fs-muted)]">
                  Weekly active-minutes goal
                </p>
                <div className="flex items-baseline gap-2 mt-1 flex-wrap">
                  <span className="font-mono text-3xl sm:text-4xl font-semibold text-[var(--fs-ink)] tabular-nums">
                    {analytics.weeklyTotalMinutes}
                  </span>
                  <span className="text-sm text-[var(--fs-muted)] font-mono tabular-nums">
                    / {analytics.goalMinutes} min
                  </span>
                </div>
              </div>

              {!editingGoal ? (
                <button
                  type="button"
                  onClick={() => {
                    setGoalDraft(String(analytics.goalMinutes));
                    setGoalError(null);
                    setEditingGoal(true);
                  }}
                  className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] text-sm font-medium text-[var(--fs-ink)] transition-colors cursor-pointer self-start whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Goal
                </button>
              ) : (
                <form onSubmit={handleGoalSubmit} className="flex flex-wrap items-start gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="15"
                        max="4200"
                        step="5"
                        aria-label="Weekly active-minutes target"
                        value={goalDraft}
                        onChange={(e) => {
                          setGoalDraft(e.target.value);
                          if (goalError) setGoalError(null);
                        }}
                        className="fs-input w-28 h-10 px-3 rounded-lg text-sm font-mono tabular-nums"
                      />
                      <button
                        type="submit"
                        aria-label="Save weekly goal"
                        className="fs-btn-accent h-10 px-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        Save
                      </button>
                      <button
                        type="button"
                        aria-label="Cancel editing goal"
                        onClick={() => {
                          setEditingGoal(false);
                          setGoalError(null);
                        }}
                        className="h-10 w-10 rounded-lg border border-[var(--fs-border)] flex items-center justify-center text-[var(--fs-muted)] hover:text-[var(--fs-ink)] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {goalError && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1" role="alert">
                        {goalError}
                      </p>
                    )}
                  </div>
                </form>
              )}
            </div>

            <div
              className="w-full h-3.5 rounded-full bg-[var(--fs-surface-alt)] border border-[var(--fs-border-subtle)] overflow-hidden"
              role="progressbar"
              aria-valuenow={analytics.goalPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Weekly active-minutes progress"
            >
              <div
                className={`h-full rounded-full transition-[width,background-color] duration-700 ease-out ${
                  analytics.goalPercent > 0 ? 'animate-progress-shine' : ''
                }`}
                style={{
                  width: `${analytics.goalPercent}%`,
                  backgroundColor: analytics.goalPercent >= 100 ? '#10B981' : accentColor,
                }}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--fs-muted)]">
              <span>
                {analytics.goalRemainingMinutes > 0
                  ? `${analytics.goalRemainingMinutes} minutes remaining to reach target`
                  : analytics.goalSurplusMinutes > 0
                    ? `Goal met with ${analytics.goalSurplusMinutes} bonus minutes`
                    : 'Weekly goal reached'}
              </span>
              <span className="font-mono tabular-nums">
                Target pace: {dailyPaceReference} min/day
              </span>
            </div>

            {/* Quick-log shortcuts for populated state */}
            {!isEmpty && (
              <div className="mt-4 pt-4 border-t border-[var(--fs-border-subtle)] flex flex-wrap items-center gap-2">
                <span className="text-xs text-[var(--fs-faint)] mr-1">Quick log:</span>
                {QUICK_STARTS.map((qs) => {
                  const Icon = qs.icon;
                  return (
                    <button
                      key={qs.label}
                      type="button"
                      onClick={() =>
                        onQuickLog({
                          activity: qs.activity,
                          category: qs.category,
                          minutes: qs.minutes,
                          source: 'manual',
                        })
                      }
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] hover:text-[var(--fs-accent-text)] text-xs font-medium text-[var(--fs-ink)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Icon className="w-3.5 h-3.5 text-[var(--fs-accent)]" />
                      {qs.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4-Column Summary Metrics Row */}
      <section className="animate-stagger-3 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="fs-card fs-card-interactive rounded-2xl p-5">
          <p className="text-xs font-medium text-[var(--fs-muted)]">Active minutes (7d)</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--fs-ink)] tabular-nums mt-1.5">
            {analytics.weeklyTotalMinutes}
          </p>
          <p className="text-xs text-[var(--fs-faint)] mt-1 tabular-nums">
            {analytics.weeklyEntriesCount} session{analytics.weeklyEntriesCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="fs-card fs-card-interactive rounded-2xl p-5">
          <p className="text-xs font-medium text-[var(--fs-muted)]">Active days (7d)</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--fs-ink)] tabular-nums mt-1.5">
            {analytics.activeDaysCount}
            <span className="text-base text-[var(--fs-faint)] font-normal"> / 7</span>
          </p>
          <p className="text-xs text-[var(--fs-faint)] mt-1">Rolling week</p>
        </div>

        <div className="fs-card fs-card-interactive rounded-2xl p-5">
          <p className="text-xs font-medium text-[var(--fs-muted)]">Current streak</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--fs-ink)] tabular-nums mt-1.5 flex items-center gap-1.5">
            {analytics.currentStreakDays}
            <span className="text-base text-[var(--fs-faint)] font-normal">
              day{analytics.currentStreakDays === 1 ? '' : 's'}
            </span>
            {analytics.currentStreakDays >= 3 && (
              <Flame className="w-5 h-5 text-[var(--fs-accent)] inline" aria-hidden="true" />
            )}
          </p>
          <p className="text-xs text-[var(--fs-faint)] mt-1 tabular-nums">
            Best: {analytics.longestStreakDays}d
          </p>
        </div>

        <div className="fs-card fs-card-interactive rounded-2xl p-5">
          <p className="text-xs font-medium text-[var(--fs-muted)]">Avg energy (7d)</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--fs-ink)] tabular-nums mt-1.5">
            {analytics.avgEnergyWeek !== null ? analytics.avgEnergyWeek : '—'}
            {analytics.avgEnergyWeek !== null && (
              <span className="text-base text-[var(--fs-faint)] font-normal"> / 5</span>
            )}
          </p>
          <p className="text-xs text-[var(--fs-faint)] mt-1">Post-activity rating</p>
        </div>
      </section>

      {/* Smart Alerts Strip (F6) + Opt-In Browser Notification Controls */}
      <section aria-label="Smart alerts" className="animate-stagger-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-[var(--fs-muted)]">
            <span className="font-semibold text-[var(--fs-ink)] text-sm">Smart alerts</span>
            <span aria-hidden="true">·</span>
            <span>Updated live from dates &amp; goal</span>
          </div>

          <button
            type="button"
            onClick={() => setRemindersOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:border-[var(--fs-accent-border)] text-xs font-semibold text-[var(--fs-ink)] transition-colors cursor-pointer whitespace-nowrap"
          >
            {notificationPrefs.enabled && permissionState === 'granted' ? (
              <Bell className="w-3.5 h-3.5 text-[var(--fs-accent)]" />
            ) : (
              <BellOff className="w-3.5 h-3.5 text-[var(--fs-muted)]" />
            )}
            {notificationPrefs.enabled && permissionState === 'granted'
              ? `Reminders · ${notificationPrefs.dailyReminderTime}`
              : 'Notification settings'}
          </button>
        </div>

        {remindersOpen && (
          <div className="fs-card rounded-2xl p-5 space-y-4 animate-view-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--fs-ink)]">
                  Browser alert notifications
                </h2>
                <p className="text-xs text-[var(--fs-muted)] mt-0.5 leading-relaxed">
                  Optional reminders sent directly by your browser while FitStreak is open. No account required.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleNotifications}
                className={`h-10 px-4 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  notificationPrefs.enabled && permissionState === 'granted'
                    ? 'bg-[var(--fs-ink)] text-[var(--fs-surface)] hover:opacity-90'
                    : 'fs-btn-accent'
                }`}
              >
                {notificationPrefs.enabled && permissionState === 'granted'
                  ? 'Turn Off Reminders'
                  : 'Enable Browser Notifications'}
              </button>
            </div>

            {permissionState === 'denied' && (
              <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-lg px-3 py-2">
                Browser notifications are currently blocked for this site. Allow notifications in your browser address-bar settings to receive desktop/phone pop-up alerts.
              </p>
            )}

            {permissionState === 'unsupported' && (
              <p className="text-xs text-[var(--fs-muted)] bg-[var(--fs-surface-alt)] border border-[var(--fs-border)] rounded-lg px-3 py-2">
                This browser does not support pop-up Notifications. All smart alerts still appear live right here in the dashboard.
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-[var(--fs-border-subtle)] items-end">
              <div className="md:col-span-4">
                <label
                  htmlFor="reminder-time"
                  className="block text-xs font-medium text-[var(--fs-ink)] mb-1.5"
                >
                  Daily reminder time
                </label>
                <input
                  id="reminder-time"
                  type="time"
                  value={notificationPrefs.dailyReminderTime}
                  onChange={(e) => onUpdateReminderTime(e.target.value)}
                  className="fs-input w-full h-10 px-3 rounded-lg text-sm font-mono tabular-nums"
                />
              </div>

              <div className="md:col-span-5">
                <label className="flex items-center gap-2.5 h-10 text-xs font-medium text-[var(--fs-ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notificationPrefs.notifyOnGoalReached}
                    onChange={(e) => onToggleGoalNotification(e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer"
                    style={{ accentColor }}
                  />
                  Notify when I reach my weekly goal
                </label>
              </div>

              <div className="md:col-span-3 flex md:justify-end">
                <button
                  type="button"
                  onClick={onSendTestNotification}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] text-xs font-semibold text-[var(--fs-ink)] transition-colors cursor-pointer whitespace-nowrap w-full md:w-auto"
                >
                  <Send className="w-3.5 h-3.5 text-[var(--fs-accent)]" />
                  Send Test Alert
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--fs-surface-alt)] border border-[var(--fs-border-subtle)] px-4 py-3 text-xs">
              <span className="font-semibold text-[var(--fs-muted)]">Next notification preview: </span>
              <span className="text-[var(--fs-ink)] font-medium">{nextNotificationPreview.title} — </span>
              <span className="text-[var(--fs-muted)]">&ldquo;{nextNotificationPreview.body}&rdquo;</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {analytics.alerts.slice(0, 2).map((alert) => {
            const style = ALERT_STYLES[alert.severity];
            const Icon = style.icon;
            return (
              <div
                key={alert.id}
                className={`rounded-xl border ${style.border} ${style.bg} px-4 py-3.5 flex items-start gap-3 transition-colors`}
              >
                <Icon className={`w-4.5 h-4.5 mt-0.5 shrink-0 ${style.iconColor}`} />
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-semibold ${style.labelColor}`}>{alert.title}</p>
                  <p className="text-sm text-[var(--fs-ink)] leading-snug mt-0.5">{alert.message}</p>
                  {alert.actionLabel && alert.actionTab && (
                    <button
                      type="button"
                      onClick={() =>
                        alert.actionTab === 'log'
                          ? onOpenLogModal()
                          : onNavigate(alert.actionTab as AppTab)
                      }
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--fs-ink)] hover:text-[var(--fs-accent)] transition-colors cursor-pointer"
                    >
                      {alert.actionLabel}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Third smart alert (energy insight) if present */}
        {analytics.alerts.length > 2 && (
          <div
            className={`rounded-xl border ${ALERT_STYLES[analytics.alerts[2].severity].border} ${ALERT_STYLES[analytics.alerts[2].severity].bg} px-4 py-3 flex items-center justify-between gap-4`}
          >
            <p className="text-sm text-[var(--fs-ink)]">
              <span className="font-semibold">{analytics.alerts[2].title}:</span>{' '}
              {analytics.alerts[2].message}
            </p>
            {analytics.alerts[2].actionLabel && analytics.alerts[2].actionTab && (
              <button
                type="button"
                onClick={() =>
                  analytics.alerts[2].actionTab === 'log'
                    ? onOpenLogModal()
                    : onNavigate(analytics.alerts[2].actionTab as AppTab)
                }
                className="text-xs font-semibold text-[var(--fs-accent)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {analytics.alerts[2].actionLabel} →
              </button>
            )}
          </div>
        )}
      </section>

      {/* Charts Row (F5) */}
      <section className="animate-stagger-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Minutes by Activity Type */}
        <div className="fs-card rounded-2xl p-5 md:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[var(--fs-ink)]">
                Minutes by activity type
              </h2>
              <p className="text-xs text-[var(--fs-muted)] mt-0.5">Last 7 days breakdown</p>
            </div>
            <div className="inline-flex items-center p-1 rounded-lg bg-[var(--fs-surface-alt)] border border-[var(--fs-border-subtle)]">
              <button
                type="button"
                onClick={() => setChartView('bar')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                  chartView === 'bar'
                    ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] shadow-sm'
                    : 'text-[var(--fs-muted)] hover:text-[var(--fs-ink)]'
                }`}
              >
                Bar
              </button>
              <button
                type="button"
                onClick={() => setChartView('donut')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                  chartView === 'donut'
                    ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] shadow-sm'
                    : 'text-[var(--fs-muted)] hover:text-[var(--fs-ink)]'
                }`}
              >
                Share
              </button>
            </div>
          </div>

          {analytics.categoryBreakdown.length === 0 ? (
            <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-medium text-[var(--fs-ink)]">No activity categories yet</p>
              <p className="text-xs text-[var(--fs-muted)] mt-1 max-w-xs">
                Log a session to see how your weekly minutes split across walking, cycling, sports, and more.
              </p>
            </div>
          ) : chartView === 'bar' ? (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.categoryBreakdown}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1F2937' : '#EEF2F6'} horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'JetBrains Mono' }}
                    axisLine={false}
                    tickLine={false}
                    unit="m"
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={112}
                    tick={{ fill: isDark ? '#E2E8F0' : '#0F172A', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [`${value} min`, 'Active time']}
                    contentStyle={tooltipStyle}
                  />
                  <Bar dataKey="minutes" radius={[0, 6, 6, 0]} maxBarSize={26}>
                    {analytics.categoryBreakdown.map((entry) => (
                      <Cell key={entry.category} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4 min-h-[250px]">
              <div className="h-[210px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.categoryBreakdown}
                      dataKey="minutes"
                      nameKey="category"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {analytics.categoryBreakdown.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: unknown) => [`${value} min`, 'Active time']}
                      contentStyle={tooltipStyle}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2.5 text-sm">
                {analytics.categoryBreakdown.map((item) => (
                  <li key={item.category} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-[var(--fs-ink)] truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.category}</span>
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[var(--fs-muted)] shrink-0">
                      {item.minutes}m · {item.percent}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Chart 2: 7-Day Movement Rhythm */}
        <div className="fs-card rounded-2xl p-5 md:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[var(--fs-ink)]">7-day movement rhythm</h2>
              <p className="text-xs text-[var(--fs-muted)] mt-0.5">
                Daily minutes vs {dailyPaceReference} min/day target pace
              </p>
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.dailyRhythm}
                margin={{ top: 12, right: 8, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1F2937' : '#EEF2F6'} vertical={false} />
                <XAxis
                  dataKey="shortDay"
                  tick={{ fill: isDark ? '#94A3B8' : '#526071', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload;
                    return row ? `${row.shortDay}, ${row.dateLabel}${row.isToday ? ' (Today)' : ''}` : '';
                  }}
                  formatter={(value: unknown) => [`${value} min`, 'Active time']}
                  contentStyle={tooltipStyle}
                />
                <ReferenceLine
                  y={dailyPaceReference}
                  stroke={isDark ? '#64748B' : '#94A3B8'}
                  strokeDasharray="4 4"
                />
                <Bar dataKey="minutes" radius={[6, 6, 0, 0]} maxBarSize={36}>
                  {analytics.dailyRhythm.map((day) => (
                    <Cell
                      key={day.date}
                      fill={
                        day.minutes === 0
                          ? isDark ? '#1E2738' : '#E2E8F0'
                          : day.isToday
                            ? accentColor
                            : isDark ? '#64748B' : '#1E293B'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* 28-Day Real Activity Consistency Heatmap */}
      <section className="fs-card rounded-2xl p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--fs-ink)]">
              28-day consistency map
            </h2>
            <p className="text-xs text-[var(--fs-muted)] mt-0.5 tabular-nums">
              {activeIn28Days} active day{activeIn28Days === 1 ? '' : 's'} logged in the last 4 weeks
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--fs-faint)]">
            <span>Rest</span>
            <span className="w-3 h-3 rounded-[3px] bg-[var(--fs-surface-alt)] border border-[var(--fs-border)]" />
            <span className="w-3 h-3 rounded-[3px]" style={{ backgroundColor: accentColor, opacity: 0.35 }} />
            <span className="w-3 h-3 rounded-[3px]" style={{ backgroundColor: accentColor, opacity: 0.65 }} />
            <span className="w-3 h-3 rounded-[3px]" style={{ backgroundColor: accentColor, opacity: 1 }} />
            <span>Strong</span>
          </div>
        </div>

        <div className="grid grid-cols-7 sm:grid-cols-14 gap-2">
          {heatmapDays.map((day) => {
            const intensity =
              day.minutes === 0
                ? 0
                : day.minutes < 20
                  ? 0.35
                  : day.minutes < 45
                    ? 0.65
                    : 1;
            return (
              <div
                key={day.date}
                title={`${day.label}: ${day.minutes} min logged${day.isToday ? ' (Today)' : ''}`}
                className={`group relative aspect-square rounded-lg border transition-transform duration-150 hover:scale-110 cursor-default flex items-center justify-center ${
                  day.isToday
                    ? 'border-[var(--fs-accent)] ring-1 ring-[var(--fs-accent)]/40'
                    : 'border-[var(--fs-border-subtle)]'
                }`}
                style={{
                  backgroundColor:
                    intensity === 0 ? 'var(--fs-surface-alt)' : accentColor,
                  opacity: intensity === 0 ? 1 : intensity,
                }}
              >
                <span
                  className={`font-mono text-[10px] tabular-nums hidden sm:inline ${
                    intensity >= 0.65 ? 'text-white font-semibold' : 'text-[var(--fs-faint)]'
                  }`}
                >
                  {day.date.slice(8)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Streak Badges & Personal Milestones */}
      <section className="fs-card rounded-2xl p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-semibold text-[var(--fs-ink)]">
              Streak badges &amp; milestones
            </h2>
            <p className="text-xs text-[var(--fs-muted)] mt-0.5 tabular-nums">
              {unlockedBadgesCount} of {analytics.badges.length} unlocked from your logged activity
            </p>
          </div>
          {!isEmpty && (
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-[var(--fs-accent)] hover:underline cursor-pointer"
            >
              View full history →
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {analytics.badges.map((badge) => {
            const pct = Math.min(
              100,
              Math.round((badge.progressCurrent / badge.progressTarget) * 100),
            );
            return (
              <div
                key={badge.id}
                className={`rounded-xl border p-4 transition-all duration-200 hover:-translate-y-0.5 ${
                  badge.unlocked
                    ? 'border-[var(--fs-accent-border)] bg-[var(--fs-accent-soft)]'
                    : 'border-[var(--fs-border)] bg-[var(--fs-surface-alt)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform ${
                      badge.unlocked
                        ? 'bg-[var(--fs-accent)] text-white shadow-sm'
                        : 'bg-[var(--fs-border)] text-[var(--fs-muted)]'
                    }`}
                  >
                    <Award className="w-4.5 h-4.5" />
                  </span>
                  <span
                    className={`text-[11px] font-mono tabular-nums font-medium ${
                      badge.unlocked ? 'text-[var(--fs-accent-text)] font-semibold' : 'text-[var(--fs-muted)]'
                    }`}
                  >
                    {badge.unlocked ? 'Unlocked' : `${badge.progressCurrent}/${badge.progressTarget}`}
                  </span>
                </div>
                <p className="text-sm font-semibold text-[var(--fs-ink)]">{badge.title}</p>
                <p className="text-xs text-[var(--fs-muted)] mt-0.5 leading-snug">{badge.description}</p>
                <div className="mt-3 h-1.5 w-full rounded-full bg-[var(--fs-border)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-[width] duration-500 ease-out"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: badge.unlocked ? accentColor : isDark ? '#64748B' : '#94A3B8',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

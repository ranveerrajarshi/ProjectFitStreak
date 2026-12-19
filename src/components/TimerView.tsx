import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Volume2, VolumeX, CheckCircle2 } from 'lucide-react';
import { ActivityCategory } from '../types';

interface TimerViewProps {
  accentColor: string;
  onLogSession: (prefill: {
    activity: string;
    category: ActivityCategory;
    minutes: number;
    notes: string;
    source: 'timer';
  }) => void;
}

const PRESETS: Array<{ label: string; minutes: number; activity: string; category: ActivityCategory }> = [
  { label: '5m Stretch', minutes: 5, activity: 'Study Stretch Break', category: 'Yoga & Mobility' },
  { label: '10m Walk', minutes: 10, activity: 'Brisk Walk', category: 'Walking' },
  { label: '20m Cardio', minutes: 20, activity: 'Cardio Session', category: 'Dance & Cardio' },
  { label: '30m Workout', minutes: 30, activity: 'Full Workout', category: 'Strength' },
];

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // Audio playback optional if blocked by browser autoplay policy
  }
}

export const TimerView: React.FC<TimerViewProps> = ({ accentColor, onLogSession }) => {
  const [mode, setMode] = useState<'countdown' | 'stopwatch'>('countdown');
  const [targetMinutes, setTargetMinutes] = useState(10);
  const [selectedActivity, setSelectedActivity] = useState('Brisk Walk');
  const [selectedCategory, setSelectedCategory] = useState<ActivityCategory>('Walking');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [completedBanner, setCompletedBanner] = useState(false);

  const startedAtRef = useRef<number | null>(null);
  const baseElapsedRef = useRef<number>(0);

  const totalTargetSeconds = Math.max(60, targetMinutes * 60);

  useEffect(() => {
    if (!isRunning) return;

    const tick = () => {
      if (startedAtRef.current === null) return;
      const nextElapsed = baseElapsedRef.current + (Date.now() - startedAtRef.current) / 1000;
      if (mode === 'countdown' && nextElapsed >= totalTargetSeconds) {
        setElapsedSeconds(totalTargetSeconds);
        setIsRunning(false);
        startedAtRef.current = null;
        baseElapsedRef.current = totalTargetSeconds;
        setCompletedBanner(true);
        if (soundEnabled) playCompletionChime();
      } else {
        setElapsedSeconds(nextElapsed);
      }
    };

    const interval = window.setInterval(tick, 200);
    return () => window.clearInterval(interval);
  }, [isRunning, mode, totalTargetSeconds, soundEnabled]);

  const handleToggleRun = () => {
    setCompletedBanner(false);
    if (isRunning) {
      if (startedAtRef.current !== null) {
        baseElapsedRef.current += (Date.now() - startedAtRef.current) / 1000;
      }
      startedAtRef.current = null;
      setIsRunning(false);
    } else {
      if (mode === 'countdown' && baseElapsedRef.current >= totalTargetSeconds) {
        baseElapsedRef.current = 0;
        setElapsedSeconds(0);
      }
      startedAtRef.current = Date.now();
      setIsRunning(true);
    }
  };

  const handleReset = () => {
    setIsRunning(false);
    startedAtRef.current = null;
    baseElapsedRef.current = 0;
    setElapsedSeconds(0);
    setCompletedBanner(false);
  };

  // Keyboard shortcuts: Space (Start/Pause), R (Reset)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleToggleRun();
      } else if (e.key === 'r' || e.key === 'R') {
        if (!e.metaKey && !e.ctrlKey && !e.altKey) {
          handleReset();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSelectPreset = (preset: (typeof PRESETS)[number]) => {
    handleReset();
    setMode('countdown');
    setTargetMinutes(preset.minutes);
    setSelectedActivity(preset.activity);
    setSelectedCategory(preset.category);
  };

  const handleSwitchMode = (nextMode: 'countdown' | 'stopwatch') => {
    handleReset();
    setMode(nextMode);
  };

  const displaySeconds =
    mode === 'countdown' ? Math.max(0, totalTargetSeconds - elapsedSeconds) : elapsedSeconds;

  const progressRatio =
    mode === 'countdown'
      ? Math.min(1, elapsedSeconds / totalTargetSeconds)
      : Math.min(1, (elapsedSeconds % 60) / 60);

  const ringRadius = 112;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressRatio);

  const loggedMinutes = Math.max(1, Math.round(elapsedSeconds / 60));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--fs-muted)] mb-1">
            Guided movement clock · Space to start/pause, R to reset
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fs-ink)] tracking-tight">
            Movement Timer
          </h1>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-[var(--fs-surface-alt)] border border-[var(--fs-border)] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => handleSwitchMode('countdown')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              mode === 'countdown'
                ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] shadow-sm'
                : 'text-[var(--fs-muted)] hover:text-[var(--fs-ink)]'
            }`}
          >
            Countdown
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('stopwatch')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              mode === 'stopwatch'
                ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] shadow-sm'
                : 'text-[var(--fs-muted)] hover:text-[var(--fs-ink)]'
            }`}
          >
            Stopwatch
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Ring Clock */}
        <section className="lg:col-span-7 fs-card rounded-2xl p-6 md:p-10 flex flex-col items-center justify-center relative overflow-hidden">
          <div className="relative w-64 h-64 flex items-center justify-center">
            {/* Subtle breathing halo ONLY while actively running */}
            {isRunning && (
              <div
                aria-hidden="true"
                className="absolute inset-3 rounded-full animate-ring-breathe pointer-events-none"
                style={{
                  boxShadow: `0 0 42px color-mix(in srgb, ${accentColor} 32%, transparent)`,
                }}
              />
            )}
            <svg className="w-64 h-64 -rotate-90 relative" viewBox="0 0 260 260" aria-hidden="true">
              <circle
                cx="130"
                cy="130"
                r={ringRadius}
                fill="none"
                stroke="var(--fs-border-subtle)"
                strokeWidth="12"
              />
              <circle
                cx="130"
                cy="130"
                r={ringRadius}
                fill="none"
                stroke={completedBanner ? '#10B981' : accentColor}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                className="transition-[stroke-dashoffset] duration-200"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              <span className="text-xs font-medium text-[var(--fs-muted)] truncate max-w-[160px]">
                {selectedActivity}
              </span>
              <span className="font-mono text-5xl font-semibold text-[var(--fs-ink)] tabular-nums tracking-tight mt-1">
                {formatClock(displaySeconds)}
              </span>
              <span className="text-xs text-[var(--fs-faint)] mt-2 font-mono tabular-nums">
                {mode === 'countdown'
                  ? `${Math.floor(elapsedSeconds / 60)}m elapsed`
                  : isRunning
                    ? 'Active session'
                    : 'Ready to move'}
              </span>
            </div>
          </div>

          {completedBanner && (
            <div className="mt-5 px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200 text-sm font-medium inline-flex items-center gap-2 animate-view-enter">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Session complete! Log it below to update your weekly streak.
            </div>
          )}

          {/* Controls */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleToggleRun}
              className="fs-btn-accent inline-flex items-center justify-center gap-2 h-12 px-7 rounded-xl text-sm font-semibold cursor-pointer"
            >
              {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {isRunning ? 'Pause' : elapsedSeconds > 0 ? 'Resume' : 'Start'}
            </button>

            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset timer"
              className="inline-flex items-center justify-center gap-1.5 h-12 px-4 rounded-xl border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:bg-[var(--fs-surface-alt)] text-sm font-medium text-[var(--fs-ink)] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              aria-label={soundEnabled ? 'Mute completion chime' : 'Unmute completion chime'}
              className="h-12 w-12 rounded-xl border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:bg-[var(--fs-surface-alt)] flex items-center justify-center text-[var(--fs-muted)] hover:text-[var(--fs-ink)] transition-colors cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="button"
            disabled={elapsedSeconds < 10}
            onClick={() => {
              setIsRunning(false);
              startedAtRef.current = null;
              onLogSession({
                activity: selectedActivity,
                category: selectedCategory,
                minutes: loggedMinutes,
                notes: `Timed ${mode} session (${formatClock(elapsedSeconds)})`,
                source: 'timer',
              });
            }}
            className="mt-5 inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-[var(--fs-ink)] text-[var(--fs-surface)] hover:opacity-90 disabled:opacity-35 disabled:cursor-not-allowed text-sm font-semibold transition-all cursor-pointer"
          >
            Log This Session{elapsedSeconds >= 10 ? ` (${loggedMinutes} min)` : ''}
          </button>
        </section>

        {/* Presets & Custom Duration */}
        <section className="lg:col-span-5 fs-card rounded-2xl p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-[var(--fs-ink)]">Quick study-break presets</h2>
            <p className="text-xs text-[var(--fs-muted)] mt-1">
              Ideal for resetting posture and energy between classes or tuition.
            </p>
            <div className="grid grid-cols-2 gap-2.5 mt-4">
              {PRESETS.map((preset) => {
                const active =
                  mode === 'countdown' &&
                  targetMinutes === preset.minutes &&
                  selectedActivity === preset.activity;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer hover:-translate-y-0.5 ${
                      active
                        ? 'border-[var(--fs-accent)] bg-[var(--fs-accent-soft)]'
                        : 'border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)]'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[var(--fs-ink)]">{preset.label}</p>
                    <p className="text-xs text-[var(--fs-muted)] mt-0.5">{preset.category}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {mode === 'countdown' && (
            <div className="pt-5 border-t border-[var(--fs-border-subtle)]">
              <label htmlFor="custom-timer-min" className="block text-sm font-medium text-[var(--fs-ink)] mb-2">
                Custom duration (minutes)
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="custom-timer-min"
                  type="range"
                  min="1"
                  max="90"
                  value={targetMinutes}
                  onChange={(e) => {
                    handleReset();
                    setTargetMinutes(Number(e.target.value));
                  }}
                  className="flex-1 cursor-pointer"
                  style={{ accentColor }}
                />
                <span className="font-mono text-sm font-semibold text-[var(--fs-ink)] tabular-nums w-14 text-right">
                  {targetMinutes} min
                </span>
              </div>
            </div>
          )}

          <div className="pt-5 border-t border-[var(--fs-border-subtle)]">
            <label htmlFor="timer-activity-name" className="block text-sm font-medium text-[var(--fs-ink)] mb-1.5">
              Session label
            </label>
            <input
              id="timer-activity-name"
              type="text"
              maxLength={60}
              value={selectedActivity}
              onChange={(e) => setSelectedActivity(e.target.value)}
              placeholder="e.g. Evening Walk"
              className="fs-input w-full h-11 px-3 rounded-lg text-sm"
            />
            <p className="text-xs text-[var(--fs-muted)] mt-2 leading-relaxed">
              When you finish at least 10 seconds, click <strong>Log This Session</strong> to transfer the time directly into your activity log.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};

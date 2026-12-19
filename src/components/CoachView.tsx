import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Send,
  RotateCcw,
  ExternalLink,
  MapPin,
  Globe,
  MessageSquare,
  AlertCircle,
  Loader2,
  Navigation,
} from 'lucide-react';
import {
  ActivityEntry,
  AnalyticsSummary,
  CoachMessage,
  CoachMode,
  CoachSource,
} from '../types';
import { buildCoachContextSummary } from '../lib/analytics';

interface CoachViewProps {
  analytics: AnalyticsSummary;
  entries: ActivityEntry[];
}

const MODE_OPTIONS: Array<{
  id: CoachMode;
  label: string;
  helper: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'coach',
    label: 'Coach Chat',
    helper: 'Uses your own activity stats for practical weekly suggestions.',
    icon: MessageSquare,
  },
  {
    id: 'search',
    label: 'Live Research',
    helper: 'Answers with up-to-date Google Search grounded health & exercise sources.',
    icon: Globe,
  },
  {
    id: 'maps',
    label: 'Nearby Places',
    helper: 'Finds real parks, tracks, and courts via Google Maps grounding.',
    icon: MapPin,
  },
];

export const CoachView: React.FC<CoachViewProps> = ({ analytics, entries }) => {
  const [mode, setMode] = useState<CoachMode>('coach');
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locNotice, setLocNotice] = useState<string | null>(null);
  const [stillFailed, setStillFailed] = useState(false);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setLocNotice('Location is not supported by this browser. Name your city or area in your prompt instead.');
      return;
    }
    setLocNotice('Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocNotice('Location ready for nearby place recommendations.');
      },
      () => {
        setLocNotice('Location permission declined. Mention your city or neighborhood in your message.');
      },
      { timeout: 8000 },
    );
  };

  const suggestedPrompts: string[] =
    mode === 'search'
      ? [
          'What do current guidelines recommend for daily student movement breaks?',
          'Quick evidence-based stretches for neck and shoulder pain from studying?',
          'How does a 15-minute brisk walk affect focus and energy?',
        ]
      : mode === 'maps'
        ? [
            'Suggest public parks or walking tracks near me for a 25-minute jog.',
            'Where can students play outdoor basketball or badminton nearby?',
            'Find scenic cycling paths suitable for beginners near my area.',
          ]
        : analytics.allTimeEntriesCount === 0
          ? [
              'Build me an easy 7-day starter plan for a busy student.',
              'Give me a 10-minute desk-side movement routine after studying.',
              'How should I choose a realistic weekly active-minutes goal?',
            ]
          : analytics.goalRemainingMinutes > 0
            ? [
                `How can I realistically close my remaining ${analytics.goalRemainingMinutes} minutes this week?`,
                'Analyze my recent energy scores and activity variety.',
                'Suggest a fun 20-minute workout that fits between tuition and dinner.',
              ]
            : [
                'I already hit my weekly goal! How should I keep steady next week?',
                'Review my activity mix and suggest one new movement type to try.',
                'How do I prevent burnout while keeping my streak alive?',
              ];

  const handleSend = async (promptOverride?: string) => {
    const trimmed = (promptOverride ?? input).trim();
    if (!trimmed || isSending) return;

    const userMsg: CoachMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      mode,
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setIsSending(true);

    try {
      const activitySummary = buildCoachContextSummary(analytics, entries);
      const res = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          message: trimmed,
          history: messages
            .filter((m) => !m.error)
            .slice(-8)
            .map((m) => ({ role: m.role, content: m.content })),
          activitySummary,
          location: mode === 'maps' ? userCoords : null,
        }),
      });

      const data = (await res.json()) as {
        text?: string;
        sources?: CoachSource[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Server error (${res.status})`);
      }

      const assistantMsg: CoachMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        mode,
        content: data.text ?? 'No response text received.',
        sources: Array.isArray(data.sources) ? data.sources : [],
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to reach FitStreak Coach.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          mode,
          content: message,
          timestamp: new Date().toISOString(),
          error: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--fs-muted)] mb-1">
            Personalized to your logs · Search &amp; Maps grounded
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fs-ink)] tracking-tight">
            FitStreak Coach
          </h1>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:bg-[var(--fs-surface-alt)] text-sm font-medium text-[var(--fs-ink)] cursor-pointer self-start sm:self-auto"
          >
            <RotateCcw className="w-4 h-4 text-[var(--fs-muted)]" />
            New chat
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {MODE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id)}
              className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl border text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'border-[var(--fs-accent)] bg-[var(--fs-accent)] text-white shadow-sm'
                  : 'border-[var(--fs-border)] bg-[var(--fs-surface)] text-[var(--fs-ink)] hover:border-[var(--fs-accent-border)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Chat Thread */}
        <section className="lg:col-span-8 fs-card rounded-2xl flex flex-col min-h-[520px] max-h-[680px] overflow-hidden">
          <div className="px-5 py-3 border-b border-[var(--fs-border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--fs-muted)]">
            <span>{MODE_OPTIONS.find((m) => m.id === mode)?.helper}</span>
            {mode === 'maps' && (
              <button
                type="button"
                onClick={requestLocation}
                className="inline-flex items-center gap-1 font-semibold text-[var(--fs-accent)] hover:underline cursor-pointer whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5" />
                {userCoords ? 'Location set' : 'Share location'}
              </button>
            )}
          </div>

          {locNotice && mode === 'maps' && (
            <div className="px-5 py-2 bg-[var(--fs-surface-alt)] border-b border-[var(--fs-border-subtle)] text-xs text-[var(--fs-muted)]">
              {locNotice}
            </div>
          )}

          {/* Scrollable Messages */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {messages.length === 0 ? (
              <div className="py-6 space-y-5">
                <div className="max-w-lg">
                  <h2 className="text-lg font-semibold text-[var(--fs-ink)]">
                    Ask anything about your movement week
                  </h2>
                  <p className="text-sm text-[var(--fs-muted)] mt-1 leading-relaxed">
                    FitStreak Coach reads your live 7-day summary ({analytics.weeklyTotalMinutes} min of {analytics.goalMinutes} min goal, {analytics.activeDaysCount}/7 active days) to give practical, student-friendly suggestions.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {suggestedPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleSend(prompt)}
                      className="text-left p-3.5 rounded-xl border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:bg-[var(--fs-accent-soft)] hover:border-[var(--fs-accent-border)] text-sm text-[var(--fs-ink)] transition-all cursor-pointer hover:translate-x-0.5"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex animate-view-enter ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 ${
                      msg.role === 'user'
                        ? 'bg-[var(--fs-accent)] text-white text-sm leading-relaxed shadow-sm'
                        : msg.error
                          ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200 text-sm'
                          : 'bg-[var(--fs-surface-alt)] border border-[var(--fs-border)] text-[var(--fs-ink)]'
                    }`}
                  >
                    {msg.error ? (
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>{msg.content}</span>
                      </div>
                    ) : msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <>
                        <div className="coach-prose">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.content}
                          </ReactMarkdown>
                        </div>

                        {/* Grounded citations & Maps places */}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-[var(--fs-border)] space-y-2">
                            <p className="text-[11px] font-semibold text-[var(--fs-muted)]">
                              {msg.mode === 'maps' ? 'Grounded places on Google Maps' : 'Sources'}
                            </p>
                            <div className="space-y-1.5">
                              {msg.sources.map((src) => (
                                <div key={src.url} className="text-xs">
                                  <a
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-medium text-[var(--fs-accent)] hover:underline"
                                  >
                                    {src.type === 'place' ? (
                                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                                    ) : (
                                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                    <span>{src.title || src.url}</span>
                                  </a>
                                  {src.reviewSnippets && src.reviewSnippets.length > 0 && (
                                    <p className="text-[var(--fs-muted)] mt-0.5 pl-4 leading-snug italic">
                                      &ldquo;{src.reviewSnippets[0]}&rdquo;
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))
            )}

            {isSending && (
              <div className="flex justify-start animate-view-enter">
                <div className="rounded-2xl bg-[var(--fs-surface-alt)] border border-[var(--fs-border)] px-4 py-3 text-sm text-[var(--fs-muted)] inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--fs-accent)]" />
                  <span>
                    {mode === 'search'
                      ? 'Checking up-to-date sources...'
                      : mode === 'maps'
                        ? 'Finding grounded places...'
                        : 'Thinking through your activity week...'}
                  </span>
                </div>
              </div>
            )}
            <div ref={threadEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-3.5 border-t border-[var(--fs-border)] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isSending}
              placeholder={
                mode === 'maps'
                  ? 'e.g. Parks for a 20-minute jog near Indiranagar, Bengaluru'
                  : mode === 'search'
                    ? 'Ask a research-backed fitness or recovery question...'
                    : 'Ask your coach for a quick routine or goal tip...'
              }
              className="fs-input flex-1 h-11 px-3.5 rounded-lg text-sm"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              aria-label="Send message"
              className="fs-btn-accent h-11 px-4 rounded-lg disabled:opacity-40 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>

        {/* Context Sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="fs-card rounded-2xl overflow-hidden">
            <div className="aspect-[4/3] bg-gradient-to-br from-[var(--fs-surface-alt)] to-[var(--fs-accent-soft)] overflow-hidden">
              {!stillFailed && (
                <img
                  src="/src/assets/images/coach_studio_still_1797663743256.jpg"
                  alt="Minimalist running shoe, water bottle, and towel on a studio surface"
                  referrerPolicy="no-referrer"
                  onError={() => setStillFailed(true)}
                  className="w-full h-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                />
              )}
            </div>
            <div className="p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--fs-ink)]">
                Shared context with Coach
              </h2>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--fs-muted)]">Last 7 days total</dt>
                  <dd className="font-mono font-semibold text-[var(--fs-ink)] tabular-nums">
                    {analytics.weeklyTotalMinutes} / {analytics.goalMinutes} min
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--fs-muted)]">Active days</dt>
                  <dd className="font-mono font-semibold text-[var(--fs-ink)] tabular-nums">
                    {analytics.activeDaysCount} / 7
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--fs-muted)]">Current streak</dt>
                  <dd className="font-mono font-semibold text-[var(--fs-ink)] tabular-nums">
                    {analytics.currentStreakDays} day{analytics.currentStreakDays === 1 ? '' : 's'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--fs-muted)]">Avg energy</dt>
                  <dd className="font-mono font-semibold text-[var(--fs-ink)] tabular-nums">
                    {analytics.avgEnergyWeek !== null ? `${analytics.avgEnergyWeek}/5` : '—'}
                  </dd>
                </div>
              </dl>
              <p className="text-[11px] text-[var(--fs-faint)] leading-relaxed pt-2 border-t border-[var(--fs-border-subtle)]">
                Advice is for general fitness motivation and student wellness only, not medical care. Stop if you feel pain or dizziness.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  Cloud,
  Flame,
  History,
  LayoutDashboard,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import { AnalyticsSummary, AppTab } from '../types';
import { ACCENT_OPTIONS, AccentId, ThemeMode } from '../lib/theme';
import { formatCompactDate } from '../lib/dateUtils';

interface SidebarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenLogModal: () => void;
  onOpenSync: () => void;
  analytics: AnalyticsSummary;
  themeMode: ThemeMode;
  onToggleThemeMode: () => void;
  accent: AccentId;
  onSelectAccent: (accent: AccentId) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  userDisplayName?: string | null;
  userEmail?: string | null;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', description: 'Weekly dashboard & alerts', icon: LayoutDashboard },
  { id: 'history', label: 'History', description: 'Saved activity records', icon: History },
  { id: 'timer', label: 'Timer', description: 'Guided movement clock', icon: Timer },
  { id: 'explore', label: 'Explore', description: 'Nearby parks & routes', icon: MapPin },
  { id: 'coach', label: 'Coach', description: 'AI fitness guidance', icon: MessageSquare },
];

const TAB_TITLES: Record<AppTab, string> = {
  overview: 'Overview',
  history: 'Activity History',
  timer: 'Movement Timer',
  explore: 'Explore Nearby Spots',
  coach: 'FitStreak Coach',
};

const FitStreakMark: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="36" height="36" rx="10" fill="var(--fs-accent)" />
    <path
      d="M11 22.5C12.8 18 16.2 13.5 23.5 11.5C21.2 15.6 19.6 18.8 18.4 23.5L25 20.5"
      stroke="white"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="13.5" cy="12" r="2.2" fill="white" />
  </svg>
);

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  onOpenLogModal,
  onOpenSync,
  analytics,
  themeMode,
  onToggleThemeMode,
  accent,
  onSelectAccent,
  collapsed,
  onToggleCollapsed,
  userDisplayName,
  userEmail,
}) => {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const miniRadius = 18;
  const miniCirc = 2 * Math.PI * miniRadius;
  const miniOffset = miniCirc * (1 - Math.min(1, analytics.goalPercent / 100));

  const handleSelectNav = (tab: AppTab) => {
    onSelectTab(tab);
    setMobileDrawerOpen(false);
  };

  const renderSidebarContent = (isCompact: boolean, isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full">
      {/* Brand Row */}
      <div
        className={`h-16 flex items-center shrink-0 border-b border-[var(--fs-border-subtle)] ${
          isCompact ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <button
          type="button"
          onClick={() => handleSelectNav('overview')}
          className="flex items-center gap-2.5 cursor-pointer group min-w-0"
          title="FitStreak"
        >
          <FitStreakMark className="w-8 h-8 shrink-0 transition-transform duration-200 group-hover:scale-105" />
          {!isCompact && (
            <span className="font-display text-lg font-extrabold tracking-tight text-[var(--fs-ink)] whitespace-nowrap truncate">
              FitStreak
            </span>
          )}
        </button>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close navigation menu"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--fs-muted)] hover:text-[var(--fs-ink)] hover:bg-[var(--fs-surface-alt)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          !isCompact && (
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--fs-muted)] hover:text-[var(--fs-ink)] hover:bg-[var(--fs-surface-alt)] transition-colors cursor-pointer shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )
        )}
      </div>

      {/* Expand trigger when collapsed on desktop */}
      {isCompact && !isMobileDrawer && (
        <div className="flex justify-center pt-3">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="w-10 h-9 rounded-lg flex items-center justify-center text-[var(--fs-muted)] hover:text-[var(--fs-ink)] hover:bg-[var(--fs-surface-alt)] transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Primary Quick CTA inside Sidebar */}
      <div className={`px-3 pt-4 ${isCompact ? 'flex justify-center' : ''}`}>
        <button
          type="button"
          onClick={() => {
            setMobileDrawerOpen(false);
            onOpenLogModal();
          }}
          title="Log Activity (L)"
          className={`fs-btn-accent rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
            isCompact ? 'w-11 h-11' : 'w-full h-11 px-4'
          }`}
        >
          <Plus className="w-4.5 h-4.5 shrink-0" />
          {!isCompact && (
            <>
              <span className="flex-1 text-left">Log Activity</span>
              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/20 text-white/95 leading-none">
                L
              </kbd>
            </>
          )}
        </button>
      </div>

      {/* Primary Navigation Links */}
      <nav aria-label="Sidebar navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {!isCompact && (
          <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[var(--fs-faint)]">
            Workspace
          </p>
        )}
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              aria-current={isActive ? 'page' : undefined}
              title={isCompact ? item.label : undefined}
              className={`w-full flex items-center rounded-xl transition-all duration-150 cursor-pointer group ${
                isCompact
                  ? 'justify-center h-11 w-11 mx-auto'
                  : 'gap-3 px-3 py-2.5 text-left'
              } ${
                isActive
                  ? 'bg-[var(--fs-accent-soft)] text-[var(--fs-accent-text)] font-semibold'
                  : 'text-[var(--fs-muted)] hover:bg-[var(--fs-surface-alt)] hover:text-[var(--fs-ink)] font-medium'
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                  isActive ? 'text-[var(--fs-accent)]' : ''
                }`}
              />
              {!isCompact && (
                <span className="flex-1 text-sm whitespace-nowrap truncate">
                  {item.label}
                </span>
              )}
              {!isCompact && item.id === 'history' && analytics.allTimeEntriesCount > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums shrink-0 ${
                    isActive ? 'text-[var(--fs-accent-text)]' : 'text-[var(--fs-faint)]'
                  }`}
                >
                  {analytics.allTimeEntriesCount}
                </span>
              )}
              {!isCompact && item.id === 'overview' && analytics.currentStreakDays > 0 && (
                <span className="inline-flex items-center gap-0.5 font-mono text-[11px] tabular-nums text-[var(--fs-accent)] shrink-0">
                  <Flame className="w-3.5 h-3.5" />
                  {analytics.currentStreakDays}
                </span>
              )}
            </button>
          );
        })}

        {/* Live Weekly Goal Mini-Widget (expanded only) */}
        {!isCompact && (
          <button
            type="button"
            onClick={() => handleSelectNav('overview')}
            className="w-full mt-5 p-3.5 rounded-xl bg-[var(--fs-surface-alt)] border border-[var(--fs-border-subtle)] hover:border-[var(--fs-accent-border)] transition-all duration-200 flex items-center gap-3 text-left cursor-pointer group"
          >
            <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
              <svg className="w-11 h-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
                <circle
                  cx="22"
                  cy="22"
                  r={miniRadius}
                  fill="none"
                  stroke="var(--fs-border)"
                  strokeWidth="4"
                />
                <circle
                  cx="22"
                  cy="22"
                  r={miniRadius}
                  fill="none"
                  stroke={analytics.goalPercent >= 100 ? '#10B981' : 'var(--fs-accent)'}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={miniCirc}
                  strokeDashoffset={miniOffset}
                  className="transition-[stroke-dashoffset] duration-500 ease-out"
                />
              </svg>
              <span className="absolute font-mono text-[10px] font-semibold tabular-nums text-[var(--fs-ink)]">
                {analytics.goalPercent}%
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[var(--fs-ink)] truncate">
                Weekly target
              </p>
              <p className="text-[11px] font-mono tabular-nums text-[var(--fs-muted)] mt-0.5 truncate">
                {analytics.weeklyTotalMinutes} / {analytics.goalMinutes} min
              </p>
            </div>
          </button>
        )}
      </nav>

      {/* Bottom Appearance & Account Controls */}
      <div className="shrink-0 border-t border-[var(--fs-border-subtle)] p-3 space-y-3">
        {/* Accent Color Swatches */}
        {!isCompact ? (
          <div className="px-1.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-medium text-[var(--fs-faint)]">
                Accent theme
              </span>
              <span className="text-[11px] font-medium text-[var(--fs-muted)]">
                {ACCENT_OPTIONS.find((a) => a.id === accent)?.label}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              {ACCENT_OPTIONS.map((opt) => {
                const selected = accent === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectAccent(opt.id)}
                    aria-label={`Use ${opt.label} accent color`}
                    aria-pressed={selected}
                    title={opt.label}
                    className={`w-7 h-7 rounded-full transition-transform duration-150 cursor-pointer flex items-center justify-center ${
                      selected
                        ? 'scale-110 ring-2 ring-offset-2 ring-[var(--fs-accent)] ring-offset-[var(--fs-sidebar)]'
                        : 'hover:scale-110 opacity-85 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: opt.swatch }}
                  >
                    {selected && <span className="w-2 h-2 rounded-full bg-white" />}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              const idx = ACCENT_OPTIONS.findIndex((a) => a.id === accent);
              const next = ACCENT_OPTIONS[(idx + 1) % ACCENT_OPTIONS.length];
              onSelectAccent(next.id);
            }}
            title={`Switch accent (${ACCENT_OPTIONS.find((a) => a.id === accent)?.label})`}
            aria-label="Cycle accent color"
            className="w-10 h-10 mx-auto rounded-xl hover:bg-[var(--fs-surface-alt)] flex items-center justify-center transition-colors cursor-pointer"
          >
            <span
              className="w-5 h-5 rounded-full ring-2 ring-offset-2 ring-[var(--fs-border)] ring-offset-[var(--fs-sidebar)] transition-transform hover:scale-110"
              style={{ backgroundColor: ACCENT_OPTIONS.find((a) => a.id === accent)?.swatch }}
            />
          </button>
        )}

        {/* Light / Dark Mode Switch */}
        <button
          type="button"
          onClick={onToggleThemeMode}
          aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={themeMode === 'dark' ? 'Light mode' : 'Dark mode'}
          className={`w-full flex items-center rounded-xl border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] text-[var(--fs-ink)] transition-all cursor-pointer ${
            isCompact ? 'justify-center w-10 h-10 mx-auto' : 'justify-between h-10 px-3'
          }`}
        >
          <span className="inline-flex items-center gap-2 text-xs font-semibold">
            {themeMode === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-[var(--fs-muted)]" />
            )}
            {!isCompact && (themeMode === 'dark' ? 'Light mode' : 'Dark mode')}
          </span>
          {!isCompact && (
            <span
              className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center ${
                themeMode === 'dark' ? 'bg-[var(--fs-accent)] justify-end' : 'bg-slate-300 justify-start'
              }`}
              aria-hidden="true"
            >
              <span className="w-3.5 h-3.5 rounded-full bg-white shadow-sm" />
            </span>
          )}
        </button>

        {/* Backup & Optional Cloud Sync */}
        <button
          type="button"
          onClick={() => {
            setMobileDrawerOpen(false);
            onOpenSync();
          }}
          title={isCompact ? 'Backup & Sync' : undefined}
          className={`w-full flex items-center rounded-xl text-[var(--fs-muted)] hover:bg-[var(--fs-surface-alt)] hover:text-[var(--fs-ink)] transition-colors cursor-pointer ${
            isCompact ? 'justify-center w-10 h-10 mx-auto' : 'gap-2.5 px-3 py-2 text-left'
          }`}
        >
          {userDisplayName || userEmail ? (
            <span className="w-6 h-6 rounded-full bg-[var(--fs-accent-soft)] text-[var(--fs-accent-text)] font-bold text-xs flex items-center justify-center shrink-0">
              {(userDisplayName || userEmail || 'U')[0].toUpperCase()}
            </span>
          ) : (
            <Cloud className="w-4 h-4 shrink-0" />
          )}
          {!isCompact && (
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-[var(--fs-ink)] truncate">
                {userDisplayName || 'Backup & Sync'}
              </span>
              <span className="block text-[11px] text-[var(--fs-faint)] truncate">
                {userEmail || 'Local default · Optional Sheets'}
              </span>
            </span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Docked Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col fixed top-0 left-0 bottom-0 z-30 bg-[var(--fs-sidebar)] border-r border-[var(--fs-border)] transition-[width] duration-250 ease-out ${
          collapsed ? 'w-[76px]' : 'w-[256px]'
        }`}
      >
        {renderSidebarContent(collapsed, false)}
      </aside>

      {/* Mobile Slide-In Navigation Drawer */}
      {mobileDrawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px] animate-backdrop-fade"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative w-[280px] max-w-[85vw] h-full bg-[var(--fs-sidebar)] border-r border-[var(--fs-border)] shadow-2xl animate-drawer-in">
            {renderSidebarContent(false, true)}
          </aside>
        </div>
      )}

      {/* Workspace Top Bar (Desktop minimalist + Mobile 3-zone) */}
      <header
        className={`sticky top-0 z-20 h-[54px] md:h-16 bg-[var(--fs-surface)]/85 backdrop-blur-md border-b border-[var(--fs-border)] transition-[margin-left] duration-250 ease-out ${
          collapsed ? 'md:ml-[76px]' : 'md:ml-[256px]'
        }`}
      >
        <div className="h-full px-4 md:px-7 flex items-center justify-between gap-4">
          {/* Left: Mobile Drawer Trigger + Brand (mobile) OR Active View Title (desktop) */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open menu and theme settings"
              className="md:hidden w-9 h-9 rounded-lg flex items-center justify-center text-[var(--fs-ink)] hover:bg-[var(--fs-surface-alt)] transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('overview')}
              className="md:hidden inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-tight text-[var(--fs-ink)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FitStreakMark className="w-7 h-7" />
              FitStreak
            </button>
            <div className="hidden md:flex items-baseline gap-2.5 min-w-0">
              <span className="font-display text-lg font-bold tracking-tight text-[var(--fs-ink)] whitespace-nowrap">
                {TAB_TITLES[activeTab]}
              </span>
              <span aria-hidden="true" className="text-[var(--fs-faint)] text-xs">
                ·
              </span>
              <span className="text-xs font-medium text-[var(--fs-muted)] whitespace-nowrap">
                {formatCompactDate(analytics.weekEndDate)}
              </span>
            </div>
          </div>

          {/* Right: Quick theme toggle (mobile/compact) + primary CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleThemeMode}
              aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="md:hidden w-9 h-9 rounded-lg flex items-center justify-center border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] text-[var(--fs-ink)] cursor-pointer shrink-0"
            >
              {themeMode === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[var(--fs-muted)]" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenLogModal}
              className="fs-btn-accent inline-flex items-center gap-1.5 h-9 md:h-10 px-3.5 md:px-4 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Log Activity</span>
              <span className="sm:hidden">Log</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation (60px height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-[var(--fs-surface)]/95 backdrop-blur-md border-t border-[var(--fs-border)] pb-safe"
      >
        <div className="grid grid-cols-5 h-full max-w-lg mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[var(--fs-accent)]'
                    : 'text-[var(--fs-muted)] hover:text-[var(--fs-ink)]'
                }`}
              >
                <Icon className={`w-5 h-5 transition-transform ${isActive ? 'scale-110' : ''}`} />
                <span className="text-[10px] font-medium tracking-tight leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};

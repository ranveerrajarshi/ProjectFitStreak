import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Cloud,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { ActivityCategory, ActivityEntry } from '../types';
import { sortEntriesNewestFirst } from '../lib/analytics';
import { ACTIVITY_CATEGORIES, CATEGORY_COLORS, ENERGY_LABELS } from '../lib/validation';
import { formatReadableDate, formatRelativeDayLabel } from '../lib/dateUtils';
import { exportEntriesToCSV } from '../lib/storage';

interface HistoryViewProps {
  entries: ActivityEntry[];
  weeklyGoalMinutes: number;
  onEdit: (entry: ActivityEntry) => void;
  onDeleteRequest: (entry: ActivityEntry) => void;
  onOpenLogModal: () => void;
  onOpenSync: () => void;
}

type SortKey = 'date' | 'minutes' | 'energy';

export const HistoryView: React.FC<HistoryViewProps> = ({
  entries,
  weeklyGoalMinutes,
  onEdit,
  onDeleteRequest,
  onOpenLogModal,
  onOpenSync,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ActivityCategory | 'All'>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const sortedAll = useMemo(() => sortEntriesNewestFirst(entries), [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = sortedAll.filter((entry) => {
      if (categoryFilter !== 'All' && entry.category !== categoryFilter) {
        return false;
      }
      if (dateFrom && entry.date < dateFrom) {
        return false;
      }
      if (dateTo && entry.date > dateTo) {
        return false;
      }
      if (q) {
        const matchActivity = entry.activity.toLowerCase().includes(q);
        const matchCategory = entry.category.toLowerCase().includes(q);
        const matchNotes = (entry.notes ?? '').toLowerCase().includes(q);
        if (!matchActivity && !matchCategory && !matchNotes) return false;
      }
      return true;
    });

    if (sortKey === 'date' && sortDir === 'desc') return filtered;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'date') {
        cmp = a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);
      } else if (sortKey === 'minutes') {
        cmp = a.minutes - b.minutes;
      } else {
        cmp = a.energyAfter - b.energyAfter;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [sortedAll, searchQuery, categoryFilter, dateFrom, dateTo, sortKey, sortDir]);

  const filteredTotalMinutes = useMemo(
    () => filteredEntries.reduce((sum, e) => sum + e.minutes, 0),
    [filteredEntries],
  );

  const hasActiveFilters = Boolean(
    searchQuery.trim() || categoryFilter !== 'All' || dateFrom || dateTo,
  );

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('All');
    setDateFrom('');
    setDateTo('');
  };

  const toggleSort = (nextKey: SortKey) => {
    if (sortKey === nextKey) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(nextKey);
      setSortDir('desc');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--fs-muted)] mb-1">
            Saved in browser · Newest first
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fs-ink)] tracking-tight">
            Activity History
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => exportEntriesToCSV(sortedAll, weeklyGoalMinutes)}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:bg-[var(--fs-surface-alt)] text-sm font-medium text-[var(--fs-ink)] transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-[var(--fs-muted)]" />
              Export CSV
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSync}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:bg-[var(--fs-surface-alt)] text-sm font-medium text-[var(--fs-ink)] transition-colors cursor-pointer"
          >
            <Cloud className="w-4 h-4 text-[var(--fs-muted)]" />
            Sync &amp; Sheets
          </button>
        </div>
      </div>

      {/* Filter & Search Bar (F4) */}
      <section className="fs-card rounded-2xl p-4 md:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search input */}
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-[var(--fs-faint)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search activities"
              placeholder="Search activity or notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="fs-input w-full h-11 pl-9 pr-3 rounded-lg text-sm"
            />
          </div>

          {/* Category dropdown */}
          <div className="md:col-span-3">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ActivityCategory | 'All')}
              className="fs-input w-full h-11 px-3 rounded-lg text-sm"
            >
              <option value="All">All categories</option>
              {ACTIVITY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Start date */}
          <div className="md:col-span-2">
            <input
              type="date"
              aria-label="Filter start date"
              title="From date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="fs-input w-full h-11 px-2.5 rounded-lg text-sm font-mono tabular-nums"
            />
          </div>

          {/* End date */}
          <div className="md:col-span-2">
            <input
              type="date"
              aria-label="Filter end date"
              title="To date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="fs-input w-full h-11 px-2.5 rounded-lg text-sm font-mono tabular-nums"
            />
          </div>

          {/* Reset button */}
          <div className="md:col-span-1">
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
              title="Reset filters"
              aria-label="Reset filters"
              className="w-full h-11 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:bg-[var(--fs-surface-alt)] disabled:opacity-40 text-sm font-medium text-[var(--fs-ink)] inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="md:hidden">Reset filters</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--fs-muted)]">
          <span className="tabular-nums">
            Showing <strong className="text-[var(--fs-ink)]">{filteredEntries.length}</strong> of{' '}
            {entries.length} record{entries.length === 1 ? '' : 's'} ·{' '}
            <strong className="text-[var(--fs-ink)] font-mono">{filteredTotalMinutes} min</strong> total
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[var(--fs-accent)] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </section>

      {/* Results List */}
      {entries.length === 0 ? (
        <section className="fs-card rounded-2xl p-10 text-center">
          <h2 className="text-lg font-semibold text-[var(--fs-ink)] mb-1.5">
            No activities saved yet
          </h2>
          <p className="text-sm text-[var(--fs-muted)] max-w-sm mx-auto mb-5">
            Let&apos;s start your journey. Every entry you log stays saved in your browser even after you refresh or reopen the app.
          </p>
          <button
            type="button"
            onClick={onOpenLogModal}
            className="fs-btn-accent inline-flex items-center gap-2 h-11 px-5 rounded-xl text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Log Activity
          </button>
        </section>
      ) : filteredEntries.length === 0 ? (
        <section className="fs-card rounded-2xl p-10 text-center">
          <h2 className="text-lg font-semibold text-[var(--fs-ink)] mb-1.5">
            No matching activities found
          </h2>
          <p className="text-sm text-[var(--fs-muted)] max-w-sm mx-auto mb-5">
            Try clearing your search or expanding the selected date range.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:bg-[var(--fs-surface-alt)] text-sm font-medium text-[var(--fs-ink)] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset Filters
          </button>
        </section>
      ) : (
        <section className="fs-card rounded-2xl overflow-hidden">
          {/* Desktop table view */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--fs-border)] bg-[var(--fs-surface-alt)] text-xs font-medium text-[var(--fs-muted)]">
                  <th className="py-3 px-5">
                    <button
                      type="button"
                      onClick={() => toggleSort('date')}
                      className="inline-flex items-center gap-1 hover:text-[var(--fs-ink)] transition-colors cursor-pointer"
                    >
                      Date
                      <ArrowUpDown className={`w-3.5 h-3.5 ${sortKey === 'date' ? 'text-[var(--fs-accent)]' : 'opacity-60'}`} />
                    </button>
                  </th>
                  <th className="py-3 px-4">Activity</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('minutes')}
                      className="inline-flex items-center gap-1 hover:text-[var(--fs-ink)] transition-colors cursor-pointer ml-auto"
                    >
                      Minutes
                      <ArrowUpDown className={`w-3.5 h-3.5 ${sortKey === 'minutes' ? 'text-[var(--fs-accent)]' : 'opacity-60'}`} />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('energy')}
                      className="inline-flex items-center gap-1 hover:text-[var(--fs-ink)] transition-colors cursor-pointer ml-auto"
                    >
                      Energy after
                      <ArrowUpDown className={`w-3.5 h-3.5 ${sortKey === 'energy' ? 'text-[var(--fs-accent)]' : 'opacity-60'}`} />
                    </button>
                  </th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--fs-border-subtle)]">
                {filteredEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-[var(--fs-surface-alt)] transition-colors"
                  >
                    <td className="py-3.5 px-5 align-top whitespace-nowrap">
                      <div className="font-mono text-xs tabular-nums text-[var(--fs-ink)]">
                        {entry.date}
                      </div>
                      <div className="text-[11px] text-[var(--fs-faint)] mt-0.5">
                        {formatRelativeDayLabel(entry.date)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="text-sm font-semibold text-[var(--fs-ink)]">
                        {entry.activity}
                      </div>
                      {entry.notes && (
                        <p className="text-xs text-[var(--fs-muted)] mt-0.5 line-clamp-2 max-w-md">
                          {entry.notes}
                        </p>
                      )}
                      {entry.source !== 'manual' && (
                        <p className="text-[11px] text-[var(--fs-faint)] mt-0.5">
                          Logged via {entry.source === 'timer' ? 'Movement Timer' : 'Explore Map'}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--fs-ink)]">
                        <span
                          className="w-2 h-2 rounded-sm shrink-0"
                          style={{ backgroundColor: CATEGORY_COLORS[entry.category] ?? '#6B7280' }}
                        />
                        {entry.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-top text-right font-mono text-sm font-semibold text-[var(--fs-ink)] tabular-nums whitespace-nowrap">
                      {entry.minutes} min
                    </td>
                    <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                      <span className="font-mono text-sm font-medium text-[var(--fs-ink)] tabular-nums">
                        {entry.energyAfter}/5
                      </span>
                      <span className="text-xs text-[var(--fs-faint)] ml-1.5">
                        {ENERGY_LABELS[entry.energyAfter].label}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(entry)}
                          aria-label={`Edit ${entry.activity}`}
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--fs-muted)] hover:text-[var(--fs-ink)] hover:bg-[var(--fs-border-subtle)] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRequest(entry)}
                          aria-label={`Delete ${entry.activity}`}
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--fs-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked tap-list view (44px+ touch targets) */}
          <ul className="md:hidden divide-y divide-[var(--fs-border-subtle)]">
            {filteredEntries.map((entry) => (
              <li key={entry.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--fs-ink)] truncate">
                      {entry.activity}
                    </p>
                    <p className="text-xs text-[var(--fs-muted)] mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>{formatReadableDate(entry.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Energy {entry.energyAfter}/5</span>
                    </p>
                    {entry.notes && (
                      <p className="text-xs text-[var(--fs-muted)] mt-1.5 leading-relaxed">
                        {entry.notes}
                      </p>
                    )}
                  </div>
                  <div className="font-mono text-sm font-semibold text-[var(--fs-ink)] tabular-nums shrink-0">
                    {entry.minutes}m
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-[var(--fs-border-subtle)] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onEdit(entry)}
                    className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg bg-[var(--fs-surface-alt)] hover:bg-[var(--fs-border-subtle)] text-xs font-medium text-[var(--fs-ink)] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRequest(entry)}
                    className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-xs font-medium text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

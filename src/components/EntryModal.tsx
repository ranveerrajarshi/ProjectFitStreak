import React, { useEffect, useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import {
  ActivityCategory,
  ActivityEntry,
  EntrySource,
  ValidationErrors,
} from '../types';
import { todayISO } from '../lib/dateUtils';
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_MAX_LENGTH,
  ACTIVITY_PRESETS,
  ENERGY_LABELS,
  NOTES_MAX_LENGTH,
  inferCategory,
  validateEntryInput,
} from '../lib/validation';

export interface EntryModalPrefill {
  activity?: string;
  category?: ActivityCategory;
  minutes?: number;
  notes?: string;
  date?: string;
  source?: EntrySource;
}

interface EntryModalProps {
  open: boolean;
  editingEntry: ActivityEntry | null;
  prefill: EntryModalPrefill | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    date: string;
    activity: string;
    category: ActivityCategory;
    minutes: number;
    energyAfter: 1 | 2 | 3 | 4 | 5;
    notes?: string;
    source: EntrySource;
  }) => void;
}

export const EntryModal: React.FC<EntryModalProps> = ({
  open,
  editingEntry,
  prefill,
  onClose,
  onSave,
}) => {
  const [date, setDate] = useState(todayISO());
  const [activity, setActivity] = useState('');
  const [category, setCategory] = useState<ActivityCategory>('Walking');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [minutes, setMinutes] = useState('');
  const [energyAfter, setEnergyAfter] = useState<1 | 2 | 3 | 4 | 5 | null>(4);
  const [notes, setNotes] = useState('');
  const [source, setSource] = useState<EntrySource>('manual');
  const [errors, setErrors] = useState<ValidationErrors>({});

  useEffect(() => {
    if (!open) return;
    if (editingEntry) {
      setDate(editingEntry.date);
      setActivity(editingEntry.activity);
      setCategory(editingEntry.category);
      setCategoryTouched(true);
      setMinutes(String(editingEntry.minutes));
      setEnergyAfter(editingEntry.energyAfter);
      setNotes(editingEntry.notes ?? '');
      setSource(editingEntry.source);
    } else if (prefill) {
      setDate(prefill.date ?? todayISO());
      setActivity(prefill.activity ?? '');
      setCategory(
        prefill.category ??
          (prefill.activity ? inferCategory(prefill.activity) : 'Walking'),
      );
      setCategoryTouched(Boolean(prefill.category));
      setMinutes(prefill.minutes ? String(Math.max(1, Math.round(prefill.minutes))) : '');
      setEnergyAfter(4);
      setNotes(prefill.notes ?? '');
      setSource(prefill.source ?? 'manual');
    } else {
      setDate(todayISO());
      setActivity('');
      setCategory('Walking');
      setCategoryTouched(false);
      setMinutes('');
      setEnergyAfter(4);
      setNotes('');
      setSource('manual');
    }
    setErrors({});
  }, [open, editingEntry, prefill]);

  if (!open) return null;

  const handlePresetClick = (preset: (typeof ACTIVITY_PRESETS)[number]) => {
    setActivity(preset.label);
    setCategory(preset.category);
    setCategoryTouched(true);
    if (!minutes.trim()) {
      setMinutes(String(preset.defaultMinutes));
    }
    setErrors((prev) => ({ ...prev, activity: undefined, minutes: undefined }));
  };

  const handleActivityChange = (value: string) => {
    setActivity(value);
    if (!categoryTouched) {
      setCategory(inferCategory(value, category));
    }
    if (errors.activity) {
      setErrors((prev) => ({ ...prev, activity: undefined }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateEntryInput({
      date,
      activity,
      minutes,
      energyAfter,
      notes,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    onSave({
      id: editingEntry?.id,
      date: date.trim(),
      activity: activity.trim(),
      category,
      minutes: validation.parsedMinutes,
      energyAfter: energyAfter as 1 | 2 | 3 | 4 | 5,
      notes: notes.trim() || undefined,
      source,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[3px] md:p-4 animate-backdrop-fade"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[var(--fs-surface)] border-t md:border border-[var(--fs-border)] rounded-t-3xl md:rounded-2xl max-h-[92vh] overflow-y-auto shadow-2xl animate-modal-pop">
        {/* Mobile grab affordance */}
        <div className="md:hidden w-10 h-1.5 bg-[var(--fs-border)] rounded-full mx-auto mt-3" />

        <div className="sticky top-0 bg-[var(--fs-surface)] px-5 md:px-6 pt-4 pb-3 border-b border-[var(--fs-border-subtle)] flex items-center justify-between z-10">
          <div>
            <h2 id="entry-modal-title" className="text-lg font-semibold text-[var(--fs-ink)]">
              {editingEntry ? 'Edit Activity' : 'Log Activity'}
            </h2>
            <p className="text-xs text-[var(--fs-muted)]">
              {editingEntry
                ? 'Update any field — dashboard charts and alerts recalculate immediately.'
                : 'Record movement time and how energized you felt after.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close activity form"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--fs-muted)] hover:text-[var(--fs-ink)] hover:bg-[var(--fs-surface-alt)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 md:p-6 space-y-5">
          {/* Quick activity presets */}
          {!editingEntry && (
            <div>
              <span className="block text-xs font-medium text-[var(--fs-muted)] mb-2">
                Quick fill
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ACTIVITY_PRESETS.slice(0, 6).map((preset) => {
                  const selected = activity.trim().toLowerCase() === preset.label.toLowerCase();
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handlePresetClick(preset)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer min-h-[34px] ${
                        selected
                          ? 'bg-[var(--fs-accent)] text-white shadow-sm'
                          : 'bg-[var(--fs-surface-alt)] text-[var(--fs-ink)] border border-[var(--fs-border)] hover:border-[var(--fs-accent-border)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Date & Minutes row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="entry-date" className="block text-sm font-medium text-[var(--fs-ink)] mb-1.5">
                Date
              </label>
              <input
                id="entry-date"
                type="date"
                max={todayISO()}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (errors.date) setErrors((prev) => ({ ...prev, date: undefined }));
                }}
                className={`fs-input w-full h-11 px-3 rounded-lg text-sm font-mono tabular-nums ${
                  errors.date ? 'border-rose-500' : ''
                }`}
              />
              {errors.date && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400" role="alert">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.date}</span>
                </p>
              )}
            </div>

            <div>
              <label htmlFor="entry-minutes" className="block text-sm font-medium text-[var(--fs-ink)] mb-1.5">
                Active minutes
              </label>
              <input
                id="entry-minutes"
                type="number"
                inputMode="numeric"
                min="1"
                max="1440"
                step="1"
                placeholder="e.g. 30"
                value={minutes}
                onChange={(e) => {
                  setMinutes(e.target.value);
                  if (errors.minutes) setErrors((prev) => ({ ...prev, minutes: undefined }));
                }}
                className={`fs-input w-full h-11 px-3 rounded-lg text-sm font-mono tabular-nums ${
                  errors.minutes ? 'border-rose-500' : ''
                }`}
              />
              {errors.minutes && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400" role="alert">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.minutes}</span>
                </p>
              )}
            </div>
          </div>

          {/* Activity & Category row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="entry-activity" className="block text-sm font-medium text-[var(--fs-ink)] mb-1.5">
                Activity name
              </label>
              <input
                id="entry-activity"
                type="text"
                maxLength={ACTIVITY_MAX_LENGTH}
                placeholder="e.g. Evening Cycling"
                value={activity}
                onChange={(e) => handleActivityChange(e.target.value)}
                className={`fs-input w-full h-11 px-3 rounded-lg text-sm ${
                  errors.activity ? 'border-rose-500' : ''
                }`}
              />
              {errors.activity && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400" role="alert">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.activity}</span>
                </p>
              )}
            </div>

            <div>
              <label htmlFor="entry-category" className="block text-sm font-medium text-[var(--fs-ink)] mb-1.5">
                Category
              </label>
              <select
                id="entry-category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as ActivityCategory);
                  setCategoryTouched(true);
                }}
                className="fs-input w-full h-11 px-3 rounded-lg text-sm"
              >
                {ACTIVITY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Energy After (1–5 rating) */}
          <div>
            <span className="block text-sm font-medium text-[var(--fs-ink)] mb-2">
              Energy after activity (1 to 5)
            </span>
            <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Energy after activity">
              {([1, 2, 3, 4, 5] as const).map((level) => {
                const selected = energyAfter === level;
                return (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setEnergyAfter(level);
                      if (errors.energyAfter) {
                        setErrors((prev) => ({ ...prev, energyAfter: undefined }));
                      }
                    }}
                    className={`min-h-[54px] rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                      selected
                        ? 'border-[var(--fs-accent)] bg-[var(--fs-accent-soft)] text-[var(--fs-accent-text)] scale-[1.03]'
                        : 'border-[var(--fs-border)] bg-[var(--fs-surface-alt)] text-[var(--fs-ink)] hover:border-[var(--fs-accent-border)]'
                    }`}
                  >
                    <span className="font-mono text-base font-semibold tabular-nums leading-none">
                      {level}
                    </span>
                    <span className="text-[11px] font-medium mt-1 leading-none">
                      {ENERGY_LABELS[level].label}
                    </span>
                  </button>
                );
              })}
            </div>
            {errors.energyAfter && (
              <p className="mt-1.5 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400" role="alert">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errors.energyAfter}</span>
              </p>
            )}
          </div>

          {/* Optional note */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="entry-notes" className="text-sm font-medium text-[var(--fs-ink)]">
                Notes <span className="text-[var(--fs-faint)] font-normal">(optional)</span>
              </label>
              <span className="text-xs font-mono tabular-nums text-[var(--fs-faint)]">
                {notes.length}/{NOTES_MAX_LENGTH}
              </span>
            </div>
            <textarea
              id="entry-notes"
              rows={2}
              maxLength={NOTES_MAX_LENGTH}
              placeholder="Location, how it felt, or who you moved with..."
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                if (errors.notes) setErrors((prev) => ({ ...prev, notes: undefined }));
              }}
              className="fs-input w-full px-3 py-2.5 rounded-lg text-sm resize-none"
            />
            {errors.notes && (
              <p className="mt-1.5 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400" role="alert">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errors.notes}</span>
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--fs-border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface)] text-sm font-medium text-[var(--fs-ink)] hover:bg-[var(--fs-surface-alt)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="fs-btn-accent h-11 px-6 rounded-lg text-sm font-semibold cursor-pointer"
            >
              {editingEntry ? 'Save Changes' : 'Save Activity'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  ExternalLink,
  FileSpreadsheet,
  LogOut,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import { ActivityEntry, GoalSettings } from '../types';
import {
  exportBackupJSON,
  exportEntriesToCSV,
  parseBackupJSON,
} from '../lib/storage';
import {
  appendToExistingGoogleSheet,
  exportToNewGoogleSheet,
  getCachedAccessToken,
  pullFromFirestore,
  signInWithGoogle,
  signOutGoogle,
  syncToFirestore,
} from '../lib/firebase';
import { ConfirmModal } from './ConfirmModal';

interface SyncExportModalProps {
  open: boolean;
  entries: ActivityEntry[];
  settings: GoalSettings;
  user: User | null;
  hasWorkspaceToken: boolean;
  onClose: () => void;
  onMergeEntries: (incoming: ActivityEntry[], incomingSettings?: GoalSettings | null) => void;
}

export const SyncExportModal: React.FC<SyncExportModalProps> = ({
  open,
  entries,
  settings,
  user,
  hasWorkspaceToken,
  onClose,
  onMergeEntries,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
    linkUrl?: string;
    linkLabel?: string;
  } | null>(null);
  const [existingSheetId, setExistingSheetId] = useState('');
  const [confirmAction, setConfirmAction] = useState<
    | null
    | { kind: 'create-sheet' }
    | { kind: 'append-sheet'; sheetId: string }
    | { kind: 'restore-json'; entries: ActivityEntry[]; settings: GoalSettings | null }
  >(null);

  if (!open) return null;

  const handleGoogleLogin = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      await signInWithGoogle();
      setStatusMessage({
        tone: 'success',
        text: 'Signed in with Google. You can now sync with Cloud Firestore and export to Google Sheets.',
      });
    } catch (err: unknown) {
      setStatusMessage({
        tone: 'error',
        text:
          err instanceof Error && err.message.includes('popup')
            ? 'Sign-in pop-up was blocked or closed. Please allow pop-ups and try again.'
            : 'Google Sign-in was cancelled or could not complete.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOutGoogle();
      setStatusMessage({
        tone: 'info',
        text: 'Signed out. Your activity log remains safely stored in this browser.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCloudPush = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const { uploadedCount } = await syncToFirestore(entries, settings);
      setStatusMessage({
        tone: 'success',
        text: `Backed up ${uploadedCount} activity record${uploadedCount === 1 ? '' : 's'} and your weekly goal to your private cloud account.`,
      });
    } catch (err: unknown) {
      setStatusMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Cloud backup failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCloudPull = async () => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const result = await pullFromFirestore();
      onMergeEntries(result.entries, result.settings);
      setStatusMessage({
        tone: 'success',
        text: `Synced ${result.entries.length} cloud record${result.entries.length === 1 ? '' : 's'} into this browser.`,
      });
    } catch (err: unknown) {
      setStatusMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not fetch cloud backup.',
      });
    } finally {
      setBusy(false);
    }
  };

  const executeCreateSheet = async () => {
    const token = getCachedAccessToken();
    if (!token) {
      setConfirmAction(null);
      setStatusMessage({
        tone: 'error',
        text: 'Please sign in with Google again to grant fresh permission for Google Sheets.',
      });
      return;
    }

    setBusy(true);
    try {
      const result = await exportToNewGoogleSheet(entries, settings, token);
      setStatusMessage({
        tone: 'success',
        text: `Created "${result.title}" with ${entries.length} row${entries.length === 1 ? '' : 's'}.`,
        linkUrl: result.spreadsheetUrl,
        linkLabel: 'Open in Google Sheets',
      });
    } catch (err: unknown) {
      setStatusMessage({
        tone: 'error',
        text:
          err instanceof Error && err.message === 'AUTH_EXPIRED'
            ? 'Your Google session expired. Please sign in again to export.'
            : err instanceof Error
              ? err.message
              : 'Could not export to Google Sheets.',
      });
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  };

  const executeAppendSheet = async (sheetId: string) => {
    const token = getCachedAccessToken();
    if (!token) {
      setConfirmAction(null);
      setStatusMessage({
        tone: 'error',
        text: 'Please sign in with Google again to grant fresh permission for Google Sheets.',
      });
      return;
    }

    setBusy(true);
    try {
      const result = await appendToExistingGoogleSheet(sheetId, entries, token);
      setStatusMessage({
        tone: 'success',
        text: `Appended ${result.rowsAppended} row${result.rowsAppended === 1 ? '' : 's'} into tab "${result.sheetName}".`,
        linkUrl: result.spreadsheetUrl,
        linkLabel: 'Open spreadsheet',
      });
    } catch (err: unknown) {
      setStatusMessage({
        tone: 'error',
        text:
          err instanceof Error && err.message === 'AUTH_EXPIRED'
            ? 'Your Google session expired. Please sign in again.'
            : err instanceof Error
              ? err.message
              : 'Could not append rows to that spreadsheet.',
      });
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  };

  const handleJsonFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupJSON(text);
      setConfirmAction({
        kind: 'restore-json',
        entries: parsed.entries,
        settings: parsed.settings,
      });
    } catch (err: unknown) {
      setStatusMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Invalid JSON backup file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const extractSpreadsheetId = (raw: string): string => {
    const trimmed = raw.trim();
    const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : trimmed;
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[3px] md:p-4 animate-backdrop-fade"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sync-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget && !busy) onClose();
        }}
      >
        <div className="w-full max-w-xl bg-[var(--fs-surface)] border-t md:border border-[var(--fs-border)] rounded-t-3xl md:rounded-2xl max-h-[92vh] overflow-y-auto shadow-2xl animate-modal-pop">
          <div className="sticky top-0 bg-[var(--fs-surface)] px-5 md:px-6 pt-5 pb-3 border-b border-[var(--fs-border-subtle)] flex items-center justify-between z-10">
            <div>
              <h2 id="sync-modal-title" className="text-lg font-semibold text-[var(--fs-ink)]">
                Backup, Cloud Sync &amp; Export
              </h2>
              <p className="text-xs text-[var(--fs-muted)]">
                Browser storage stays default with no login required.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close backup and sync dialog"
              className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--fs-muted)] hover:text-[var(--fs-ink)] hover:bg-[var(--fs-surface-alt)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 md:p-6 space-y-6">
            {statusMessage && (
              <div
                className={`rounded-xl border px-4 py-3 text-sm flex items-start gap-2.5 ${
                  statusMessage.tone === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                    : statusMessage.tone === 'error'
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
                      : 'bg-[var(--fs-surface-alt)] border-[var(--fs-border)] text-[var(--fs-ink)]'
                }`}
              >
                {statusMessage.tone === 'error' ? (
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p>{statusMessage.text}</p>
                  {statusMessage.linkUrl && (
                    <a
                      href={statusMessage.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline mt-1"
                    >
                      {statusMessage.linkLabel ?? 'Open link'}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Section 1: Offline Local Backup (No Login) */}
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--fs-ink)]">
                  Offline browser backup (no account)
                </h3>
                <p className="text-xs text-[var(--fs-muted)] mt-0.5">
                  Download your {entries.length} record{entries.length === 1 ? '' : 's'} as CSV or JSON anytime, or restore a saved backup.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={entries.length === 0}
                  onClick={() => exportEntriesToCSV(entries, settings.weeklyGoalMinutes)}
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] disabled:opacity-50 text-sm font-medium text-[var(--fs-ink)] cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <Download className="w-4 h-4 text-[var(--fs-muted)]" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => exportBackupJSON(entries, settings)}
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] text-sm font-medium text-[var(--fs-ink)] cursor-pointer transition-colors"
                >
                  <Download className="w-4 h-4 text-[var(--fs-muted)]" />
                  Backup JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] text-sm font-medium text-[var(--fs-ink)] cursor-pointer transition-colors"
                >
                  <Upload className="w-4 h-4 text-[var(--fs-muted)]" />
                  Restore JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={handleJsonFilePick}
                />
              </div>
            </section>

            {/* Section 2: Optional Google Sign-in for Cloud Firestore + Sheets */}
            <section className="pt-5 border-t border-[var(--fs-border)] space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--fs-ink)] flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-[var(--fs-accent)]" />
                  Optional Cloud Sync &amp; Google Sheets
                </h3>
                <p className="text-xs text-[var(--fs-muted)] mt-1 leading-relaxed">
                  Sign in with Google only if you want cross-device Firestore backup or direct Google Sheets export (with your permission).
                </p>
              </div>

              {!user ? (
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={busy}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  </div>
                  <span>{busy ? 'Connecting...' : 'Sign in with Google'}</span>
                </button>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--fs-surface-alt)] border border-[var(--fs-border)]">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--fs-ink)] truncate">
                        {user.displayName || 'Google Account'}
                      </p>
                      <p className="text-xs text-[var(--fs-muted)] truncate">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface)] hover:bg-[var(--fs-surface-alt)] text-xs font-medium text-[var(--fs-ink)] cursor-pointer shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </div>

                  {/* Firestore sync actions */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCloudPush}
                      disabled={busy}
                      className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[var(--fs-ink)] text-[var(--fs-surface)] hover:opacity-90 disabled:opacity-50 text-sm font-semibold cursor-pointer"
                    >
                      <CloudUpload className="w-4 h-4" />
                      Save to Cloud
                    </button>
                    <button
                      type="button"
                      onClick={handleCloudPull}
                      disabled={busy}
                      className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] disabled:opacity-50 text-sm font-medium text-[var(--fs-ink)] cursor-pointer"
                    >
                      <CloudDownload className="w-4 h-4" />
                      Pull &amp; Merge
                    </button>
                  </div>

                  {/* Google Sheets export */}
                  <div className="pt-4 border-t border-[var(--fs-border-subtle)] space-y-3">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h4 className="text-sm font-semibold text-[var(--fs-ink)]">
                        Google Sheets Export
                      </h4>
                    </div>

                    {!hasWorkspaceToken ? (
                      <div className="text-xs text-[var(--fs-muted)] flex flex-wrap items-center gap-3">
                        <span>Refresh your Google session to enable writing to Google Sheets.</span>
                        <button
                          type="button"
                          onClick={handleGoogleLogin}
                          className="font-semibold text-[var(--fs-accent)] hover:underline cursor-pointer"
                        >
                          Reconnect Google
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <button
                          type="button"
                          disabled={busy || entries.length === 0}
                          onClick={() => setConfirmAction({ kind: 'create-sheet' })}
                          className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer disabled:cursor-not-allowed"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                          Create New Google Sheet ({entries.length} rows)
                        </button>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            placeholder="Existing Google Sheet URL or ID..."
                            value={existingSheetId}
                            onChange={(e) => setExistingSheetId(e.target.value)}
                            className="fs-input flex-1 h-10 px-3 rounded-lg text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy || entries.length === 0 || !existingSheetId.trim()}
                            onClick={() =>
                              setConfirmAction({
                                kind: 'append-sheet',
                                sheetId: extractSpreadsheetId(existingSheetId),
                              })
                            }
                            className="h-10 px-4 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] disabled:opacity-50 text-xs font-semibold text-[var(--fs-ink)] cursor-pointer whitespace-nowrap"
                          >
                            Append Rows
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Explicit confirmations before mutating Google Sheets or merging restored JSON */}
      <ConfirmModal
        open={confirmAction?.kind === 'create-sheet'}
        title="Create new Google Sheet?"
        description={`This will create a new spreadsheet in your Google Drive named "FitStreak Activity Log" and write ${entries.length} activity record${entries.length === 1 ? '' : 's'} into it.`}
        confirmLabel="Create & Export"
        tone="primary"
        isBusy={busy}
        onConfirm={() => void executeCreateSheet()}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmModal
        open={confirmAction?.kind === 'append-sheet'}
        title="Append rows to spreadsheet?"
        description={`This will append ${entries.length} activity row${entries.length === 1 ? '' : 's'} to the first worksheet tab of the Google Sheet you specified. Existing rows will not be deleted.`}
        confirmLabel="Confirm Append"
        tone="primary"
        isBusy={busy}
        onConfirm={() => {
          if (confirmAction?.kind === 'append-sheet') {
            void executeAppendSheet(confirmAction.sheetId);
          }
        }}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmModal
        open={confirmAction?.kind === 'restore-json'}
        title="Merge backup file?"
        description={
          confirmAction?.kind === 'restore-json'
            ? `Merge ${confirmAction.entries.length} activity record${confirmAction.entries.length === 1 ? '' : 's'} from this JSON backup into your current browser history? Duplicate IDs will keep the most recently updated entry.`
            : ''
        }
        confirmLabel="Merge Backup"
        tone="primary"
        onConfirm={() => {
          if (confirmAction?.kind === 'restore-json') {
            onMergeEntries(confirmAction.entries, confirmAction.settings);
            setStatusMessage({
              tone: 'success',
              text: `Merged ${confirmAction.entries.length} record${confirmAction.entries.length === 1 ? '' : 's'} from backup.`,
            });
          }
          setConfirmAction(null);
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </>
  );
};

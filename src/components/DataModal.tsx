import { useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  FileSpreadsheet,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppSettings, GigHubState } from '../types';
import { validateImportedBackup } from '../utils/storage';
import { PWAInstallCard } from './PWAStatus';

interface DataModalProps {
  open: boolean;
  onClose: () => void;
  state: GigHubState;
  user: User | null;
  cloudStatus: 'idle' | 'syncing' | 'error';
  lastSyncedAt: string | null;
  syncingFx: boolean;
  onSyncFx: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  onPushLocalToCloud: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onImportState: (next: GigHubState) => void;
  onClearLogs: () => void;
  onResetAll: () => void;
}

const SHORTCUTS = [
  { keys: 'Ctrl / Cmd + K', label: 'Search logs, snippets, platforms, skills & expenses' },
  { keys: 'Space', label: 'Start / Pause active timer' },
  { keys: 'L', label: 'Log active session' },
  { keys: '1 – 5', label: 'Switch tabs (Overview, Snippets, Platforms, Skills, Logs)' },
  { keys: '/', label: 'Search snippets clipboard' },
  { keys: '?', label: 'Open Data, Sync & Shortcuts panel' },
  { keys: 'Esc', label: 'Close open modal' },
];

export function DataModal({
  open,
  onClose,
  state,
  user,
  cloudStatus,
  lastSyncedAt,
  syncingFx,
  onSyncFx,
  onSignIn,
  onSignOut,
  onSyncNow,
  onPushLocalToCloud,
  onUpdateSettings,
  onExportJson,
  onExportCsv,
  onImportState,
  onClearLogs,
  onResetAll,
}: DataModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateImportedBackup(parsed);
      onImportState(validated);
      onClose();
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Failed to read backup file.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gighub-data-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl">
        <div className="kenya-hairline sticky top-0 z-10 h-[2px] w-full" aria-hidden="true" />
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <h2
            id="gighub-data-title"
            className="text-base font-semibold text-[#F8FAFC]"
          >
            Cloud Sync, Rates & Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1 rounded-md text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="divide-y divide-white/[0.08]">
          {/* Installable PWA card */}
          <section className="p-5">
            <PWAInstallCard />
          </section>

          {/* Optional Google Cloud Sync */}
          <section className="p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-medium text-[#94A3B8]">
                Optional Cloud Sync
              </h3>
              {user ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#34D399]">
                  <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                  {cloudStatus === 'syncing'
                    ? 'Syncing...'
                    : cloudStatus === 'error'
                    ? 'Sync error'
                    : 'Connected'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
                  <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Local only
                </span>
              )}
            </div>

            {!user ? (
              <>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  GigHub works offline right now. Sign in with Google anytime to back up
                  and sync your sessions, snippets, platforms, and roadmap privately
                  across your laptop and phone.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="btn-press inline-flex h-9 items-center gap-2 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981]"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    Sign in with Google
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="rounded-lg glass-inset px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-[#F8FAFC]">
                      {user.displayName || user.email}
                    </div>
                    <div className="text-[#64748B]">{user.email}</div>
                  </div>
                  {lastSyncedAt && (
                    <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                      Synced{' '}
                      {new Date(lastSyncedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onSyncNow}
                    disabled={cloudStatus === 'syncing'}
                    className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#00A859]/50 bg-[#00A859]/15 px-3.5 text-xs font-medium text-[#34D399] hover:bg-[#00A859]/25 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        cloudStatus === 'syncing' ? 'animate-spin' : ''
                      }`}
                    />
                    Pull from Cloud
                  </button>
                  <button
                    type="button"
                    onClick={onPushLocalToCloud}
                    disabled={cloudStatus === 'syncing'}
                    className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.1] disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Push Local to Cloud
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] ml-auto"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Rates, Tax Reserve & Targets */}
          <section className="p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-medium text-[#94A3B8]">
                Targets, Conversion & Tax Reserve
              </h3>
              <button
                type="button"
                onClick={onSyncFx}
                disabled={syncingFx}
                className="btn-press inline-flex items-center gap-1 text-[11px] font-medium text-[#34D399] hover:text-[#6EE7B7] disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${syncingFx ? 'animate-spin' : ''}`} />
                Sync live FX
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>USD to KES</span>
                <input
                  type="number"
                  min="1"
                  step="0.1"
                  value={state.settings.usdToKes}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v > 0) {
                      onUpdateSettings({ usdToKes: v });
                    }
                  }}
                  className="h-9 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>Daily goal ($)</span>
                <input
                  type="number"
                  min="0"
                  step="5"
                  value={state.settings.dailyGoalUsd}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v >= 0) {
                      onUpdateSettings({ dailyGoalUsd: v });
                    }
                  }}
                  className="h-9 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>Min rate ($/h)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={state.settings.minHourlyRateUsd}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v >= 0) {
                      onUpdateSettings({ minHourlyRateUsd: v });
                    }
                  }}
                  className="h-9 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>Tax reserve %</span>
                <input
                  type="number"
                  min="0"
                  max="80"
                  step="0.5"
                  value={state.settings.taxReservePercent}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v >= 0 && v <= 80) {
                      onUpdateSettings({ taxReservePercent: v });
                    }
                  }}
                  className="h-9 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>Weekly goal ($)</span>
                <input
                  type="number"
                  min="0"
                  step="10"
                  value={state.settings.weeklyGoalUsd}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v >= 0) {
                      onUpdateSettings({ weeklyGoalUsd: v });
                    }
                  }}
                  className="h-9 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>Monthly goal ($)</span>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={state.settings.monthlyGoalUsd}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v >= 0) {
                      onUpdateSettings({ monthlyGoalUsd: v });
                    }
                  }}
                  className="h-9 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
                />
              </label>
            </div>
          </section>

          {/* Break & Idle Reminders */}
          <section className="p-5 flex flex-col gap-3">
            <h3 className="text-xs font-medium text-[#94A3B8]">
              Break & Idle Nudges
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>Break reminder (min, 0=off)</span>
                <input
                  type="number"
                  min="0"
                  max="240"
                  step="5"
                  value={state.settings.breakReminderMinutes}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (Number.isFinite(v) && v >= 0 && v <= 240) {
                      onUpdateSettings({ breakReminderMinutes: v });
                    }
                  }}
                  className="h-9 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>Idle nudge (min, 0=off)</span>
                <input
                  type="number"
                  min="0"
                  max="120"
                  step="1"
                  value={state.settings.idleNudgeMinutes}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (Number.isFinite(v) && v >= 0 && v <= 120) {
                      onUpdateSettings({ idleNudgeMinutes: v });
                    }
                  }}
                  className="h-9 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
                />
              </label>
              <label className="inline-flex h-9 items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.settings.soundAlerts}
                  onChange={(e) =>
                    onUpdateSettings({ soundAlerts: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-[#00A859]"
                />
                <span>Gentle chime alert</span>
              </label>
            </div>
          </section>

          {/* Backups & CSV Export */}
          <section className="p-5 flex flex-col gap-3">
            <h3 className="text-xs font-medium text-[#94A3B8]">
              Local Backup & Exports
            </h3>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onExportJson}
                className="btn-press inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3.5 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.12]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export JSON Backup
              </button>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="btn-press inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.1]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Import JSON
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleFileChange}
              />

              <button
                type="button"
                onClick={onExportCsv}
                disabled={state.sessions.length === 0}
                className="btn-press inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.1] disabled:opacity-40"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                Export CSV
              </button>
            </div>
            {importError && (
              <p className="text-xs text-[#FB7185]" role="alert">
                {importError}
              </p>
            )}
          </section>

          {/* Keyboard Shortcuts */}
          <section className="p-5 flex flex-col gap-3">
            <h3 className="text-xs font-medium text-[#94A3B8]">
              Keyboard Shortcuts
            </h3>
            <div className="grid grid-cols-1 gap-1.5 text-xs">
              {SHORTCUTS.map((sc) => (
                <div
                  key={sc.keys}
                  className="flex items-center justify-between gap-4 py-1"
                >
                  <span className="text-[#CBD5E1]">{sc.label}</span>
                  <kbd className="rounded border border-white/[0.14] bg-black/40 px-2 py-0.5 font-mono text-[11px] text-[#94A3B8] whitespace-nowrap shrink-0">
                    {sc.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </section>

          {/* Reset Controls */}
          <section className="p-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (!confirmClear) {
                  setConfirmClear(true);
                  window.setTimeout(() => setConfirmClear(false), 3500);
                  return;
                }
                setConfirmClear(false);
                onClearLogs();
              }}
              className={`btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${
                confirmClear
                  ? 'border-[#C81E32]/60 bg-[#C81E32]/20 text-[#FECDD3]'
                  : 'border-white/[0.1] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {confirmClear ? 'Confirm Clear All Logs' : 'Clear Earnings Logs'}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!confirmReset) {
                  setConfirmReset(true);
                  window.setTimeout(() => setConfirmReset(false), 3500);
                  return;
                }
                setConfirmReset(false);
                onResetAll();
                onClose();
              }}
              className={`btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${
                confirmReset
                  ? 'border-[#C81E32]/60 bg-[#C81E32]/20 text-[#FECDD3]'
                  : 'border-white/[0.1] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {confirmReset ? 'Confirm Reset Defaults' : 'Reset Demo Data'}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}

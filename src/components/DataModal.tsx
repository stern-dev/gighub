import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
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
import {
  getNotificationPermission,
  requestNotificationPermission,
  sendBrowserNotification,
  type BrowserNotificationPermission,
} from '../utils/notifications';
import { validateImportedBackup } from '../utils/storage';
import { PWAInstallCard } from './PWAStatus';

type DataTab = 'sync' | 'goals' | 'backup' | 'shortcuts';

interface DataModalProps {
  open: boolean;
  onClose: () => void;
  state: GigHubState;
  activeRecordCount: number;
  user: User | null;
  cloudStatus: 'idle' | 'syncing' | 'error';
  liveConnected: boolean;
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
  sampleCount?: number;
  onClearSampleData?: () => void;
  onClearLogs: () => void;
  onResetAll: () => void;
}

const TABS: { id: DataTab; label: string }[] = [
  { id: 'sync', label: 'Sync & App' },
  { id: 'goals', label: 'Goals & Rates' },
  { id: 'backup', label: 'Backup & Reset' },
  { id: 'shortcuts', label: 'Shortcuts' },
];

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
  activeRecordCount,
  user,
  cloudStatus,
  liveConnected,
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
  sampleCount = 0,
  onClearSampleData,
  onClearLogs,
  onResetAll,
}: DataModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<DataTab>('sync');
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmClearSamples, setConfirmClearSamples] = useState(false);
  const [notifPermission, setNotifPermission] = useState<BrowserNotificationPermission>(
    () => getNotificationPermission()
  );
  const [testSent, setTestSent] = useState(false);

  useEffect(() => {
    if (open) {
      setNotifPermission(getNotificationPermission());
      setTestSent(false);
    }
  }, [open]);

  if (!open) return null;

  const activeSessionCount = state.sessions.filter((s) => !s.deletedAt).length;
  const alertsActive =
    Boolean(state.settings.browserNotifications) && notifPermission === 'granted';

  const handleToggleBrowserAlerts = async (checked: boolean) => {
    if (!checked) {
      onUpdateSettings({ browserNotifications: false });
      return;
    }
    const perm = await requestNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      onUpdateSettings({ browserNotifications: true });
    } else {
      onUpdateSettings({ browserNotifications: false });
    }
  };

  const handleTestNotification = () => {
    const ok = sendBrowserNotification('GigHub desktop alerts enabled', {
      body: 'You will get alerts for completed sprints, breaks, and paused timers.',
      tag: 'gighub-test',
    });
    if (ok) {
      setTestSent(true);
      window.setTimeout(() => setTestSent(false), 2000);
    }
  };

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
      <div className="glass-panel-strong modal-enter relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl">
        <div className="kenya-hairline sticky top-0 z-10 h-[2px] w-full" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
          <h2
            id="gighub-data-title"
            className="text-base font-semibold text-[#F8FAFC]"
          >
            Sync, Settings & Data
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

        {/* Tab Bar */}
        <div
          className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.08] px-4 py-2"
          role="tablist"
          aria-label="Data modal sections"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`btn-press rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-white/[0.12] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.05]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab: Sync & App */}
        {tab === 'sync' && (
          <div className="divide-y divide-white/[0.08]">
            <section className="p-5">
              <PWAInstallCard />
            </section>

            <section className="p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-medium text-[#94A3B8]">
                  Live Cloud Sync
                </h3>
                {user ? (
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      cloudStatus === 'error'
                        ? 'text-[#FB7185]'
                        : liveConnected
                        ? 'text-[#34D399]'
                        : 'text-[#F59E0B]'
                    }`}
                  >
                    <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                    {cloudStatus === 'syncing'
                      ? 'Syncing...'
                      : cloudStatus === 'error'
                      ? 'Sync error'
                      : liveConnected
                      ? 'Live listening'
                      : 'Reconnecting...'}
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
                    GigHub works offline right now. Sign in with Google anytime for
                    live cross-device sync (including deletions, invoices, expenses,
                    and settings) across your laptop and phone.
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
                  <div className="rounded-lg glass-inset px-3.5 py-3 text-xs flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-[#F8FAFC]">
                          {user.displayName || user.email}
                        </div>
                        <div className="text-[#64748B]">{user.email}</div>
                      </div>
                      <span className="font-mono text-[11px] text-[#34D399] tabular-nums">
                        {activeRecordCount} active records
                      </span>
                    </div>
                    <div className="pt-1 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                      <span>Conflict-free LWW · deletions synced</span>
                      <span className="font-mono tabular-nums">
                        {lastSyncedAt
                          ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}`
                          : 'Waiting for first sync'}
                      </span>
                    </div>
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
                      Pull &amp; Merge
                    </button>
                    <button
                      type="button"
                      onClick={onPushLocalToCloud}
                      disabled={cloudStatus === 'syncing'}
                      className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.1] disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Push All to Cloud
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
          </div>
        )}

        {/* Tab: Goals & Rates */}
        {tab === 'goals' && (
          <div className="divide-y divide-white/[0.08]">
            <section className="p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-medium text-[#94A3B8]">
                  Targets, Conversion &amp; Tax Reserve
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

            <section className="p-5 flex flex-col gap-3">
              <h3 className="text-xs font-medium text-[#94A3B8]">
                Break &amp; Idle Nudges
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

              <div className="mt-1 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  {alertsActive ? (
                    <Bell className="h-4 w-4 text-[#34D399] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <BellOff className="h-4 w-4 text-[#64748B] shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-[#F8FAFC]">
                      <span>Desktop alerts (this device)</span>
                      <span className="text-[#475569]">·</span>
                      <span
                        className={
                          alertsActive
                            ? 'text-[#34D399]'
                            : notifPermission === 'denied'
                            ? 'text-[#FB7185]'
                            : 'text-[#64748B]'
                        }
                      >
                        {notifPermission === 'unsupported'
                          ? 'Not supported'
                          : notifPermission === 'denied'
                          ? 'Blocked in browser'
                          : alertsActive
                          ? 'Enabled'
                          : 'Off'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      {notifPermission === 'denied'
                        ? 'Allow notifications for this site in your browser settings to enable alerts.'
                        : 'Notify when a Pomodoro sprint ends, a break is due, or your timer pauses too long.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {alertsActive && (
                    <button
                      type="button"
                      onClick={handleTestNotification}
                      className="btn-press rounded-md border border-white/[0.12] bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-white/[0.1]"
                    >
                      {testSent ? 'Sent!' : 'Send test'}
                    </button>
                  )}
                  <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alertsActive}
                      disabled={notifPermission === 'unsupported'}
                      onChange={(e) => void handleToggleBrowserAlerts(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#00A859] disabled:opacity-40"
                    />
                    <span>{alertsActive ? 'On' : 'Enable'}</span>
                  </label>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Tab: Backup & Reset */}
        {tab === 'backup' && (
          <div className="divide-y divide-white/[0.08]">
            <section className="p-5 flex flex-col gap-3">
              <h3 className="text-xs font-medium text-[#94A3B8]">
                Local Backup &amp; Exports
              </h3>
              <p className="text-xs text-[#64748B]">
                Save a full JSON snapshot of your workspace anytime or export your
                active session logs to CSV for tax records.
              </p>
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
                  disabled={activeSessionCount === 0}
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

            <section className="p-5 flex flex-col gap-3">
              <h3 className="text-xs font-medium text-[#94A3B8]">
                Sample Data &amp; Danger Zone
              </h3>
              <div className="flex flex-wrap items-center gap-2.5">
                {sampleCount > 0 && onClearSampleData && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmClearSamples) {
                        setConfirmClearSamples(true);
                        window.setTimeout(() => setConfirmClearSamples(false), 3500);
                        return;
                      }
                      setConfirmClearSamples(false);
                      onClearSampleData();
                    }}
                    className={`btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${
                      confirmClearSamples
                        ? 'border-[#F59E0B]/60 bg-[#F59E0B]/20 text-[#FDE68A]'
                        : 'border-[#00A859]/35 bg-[#00A859]/10 text-[#6EE7B7] hover:bg-[#00A859]/18'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {confirmClearSamples
                      ? `Confirm Remove ${sampleCount} Sample Items`
                      : `Clear Sample Data (${sampleCount})`}
                  </button>
                )}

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
              </div>
            </section>
          </div>
        )}

        {/* Tab: Shortcuts */}
        {tab === 'shortcuts' && (
          <section className="p-5 flex flex-col gap-3">
            <h3 className="text-xs font-medium text-[#94A3B8]">
              Keyboard Shortcuts
            </h3>
            <div className="grid grid-cols-1 gap-2 text-xs">
              {SHORTCUTS.map((sc) => (
                <div
                  key={sc.keys}
                  className="flex items-center justify-between gap-4 py-1.5 border-b border-white/[0.06] last:border-b-0"
                >
                  <span className="text-[#CBD5E1]">{sc.label}</span>
                  <kbd className="rounded border border-white/[0.14] bg-black/40 px-2 py-0.5 font-mono text-[11px] text-[#94A3B8] whitespace-nowrap shrink-0">
                    {sc.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

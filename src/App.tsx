import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  LayoutGrid,
  ClipboardCopy,
  Briefcase,
  CheckSquare,
  ListOrdered,
  Database,
  Search,
  X,
} from 'lucide-react';
import type {
  ActiveTimerState,
  AppSettings,
  ChecklistItem,
  ClientProfile,
  ExpenseItem,
  GigHubState,
  InvoiceStatus,
  PayoutStatus,
  PlatformItem,
  SavedInvoice,
  SessionLog,
  SkillItem,
  SnippetItem,
  ViewId,
} from './types';
import {
  copyToClipboard,
  createIdleTimer,
  exportExpensesCsv,
  exportJsonBackup,
  exportSessionsCsv,
  loadState,
  saveState,
} from './utils/storage';
import {
  computeTodayWeekMonth,
  extractSnippetPlaceholders,
  formatClock,
  formatUsd,
  getStartOfMonth,
  makeId,
} from './utils/format';
import { fetchLiveUsdToKes } from './utils/fx';
import { playGentleChime } from './utils/sound';
import { sendBrowserNotification } from './utils/notifications';
import { createSeedState, isSampleRecordId } from './data/seedData';
import { auth } from './lib/firebase';
import {
  mergeById,
  mergeCloudAndLocalWorkspace,
  pullCloudWorkspace,
  pushFullWorkspace,
  removeChecklistDoc,
  removeClientProfileDoc,
  removeExpenseDoc,
  removeInvoiceDoc,
  removePlatformDoc,
  removeSessionDoc,
  removeSkillDoc,
  removeSnippetDoc,
  signInWithGoogle,
  signOutFromCloud,
  subscribeToCloudWorkspace,
  syncSettingsDoc,
  upsertChecklistDoc,
  upsertClientProfileDoc,
  upsertExpenseDoc,
  upsertInvoiceDoc,
  upsertPlatformDoc,
  upsertSessionDoc,
  upsertSkillDoc,
  upsertSnippetDoc,
} from './services/cloudSync';
import { EarningsBar } from './components/EarningsBar';
import { EarningsChart } from './components/EarningsChart';
import { ShiftTimer } from './components/ShiftTimer';
import { QuickSnippetsTray, SnippetsView } from './components/SnippetsView';
import { LogsView, RecentSessions } from './components/LogsView';
import { DailyChecklistCard } from './components/DailyChecklistCard';
import type { AIHelperMode } from './components/AIHelperModal';
import { OfflineIndicator } from './components/PWAStatus';
import { ToastStack, type ToastMessage } from './components/Toast';

const PlatformsView = lazy(() =>
  import('./components/PlatformsView').then((m) => ({ default: m.PlatformsView }))
);
const SkillsView = lazy(() =>
  import('./components/SkillsView').then((m) => ({ default: m.SkillsView }))
);
const SessionEditModal = lazy(() =>
  import('./components/SessionEditModal').then((m) => ({ default: m.SessionEditModal }))
);
const InvoiceModal = lazy(() =>
  import('./components/InvoiceModal').then((m) => ({ default: m.InvoiceModal }))
);
const DataModal = lazy(() =>
  import('./components/DataModal').then((m) => ({ default: m.DataModal }))
);
const EndOfDayModal = lazy(() =>
  import('./components/EndOfDayModal').then((m) => ({ default: m.EndOfDayModal }))
);
const SnippetFillModal = lazy(() =>
  import('./components/SnippetFillModal').then((m) => ({ default: m.SnippetFillModal }))
);
const GlobalSearchModal = lazy(() =>
  import('./components/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }))
);
const AIHelperModal = lazy(() =>
  import('./components/AIHelperModal').then((m) => ({ default: m.AIHelperModal }))
);
const TaxStatementModal = lazy(() =>
  import('./components/TaxStatementModal').then((m) => ({ default: m.TaxStatementModal }))
);

const SAMPLE_BANNER_DISMISSED_KEY = 'gighub_sample_banner_dismissed_v1';
const DEFAULT_TITLE = 'GigHub — Freelancer & Remote Work Command Center';

const NAV_ITEMS: { id: ViewId; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'snippets', label: 'Snippets', icon: ClipboardCopy },
  { id: 'platforms', label: 'Platforms', icon: Briefcase },
  { id: 'skills', label: 'Skills', icon: CheckSquare },
  { id: 'logs', label: 'Logs', icon: ListOrdered },
];

export default function App() {
  const [state, setState] = useState<GigHubState>(() => loadState());
  const [view, setView] = useState<ViewId>('overview');
  const [dataOpen, setDataOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [taxStatementOpen, setTaxStatementOpen] = useState(false);
  const [wrapOpen, setWrapOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMode, setAiMode] = useState<AIHelperMode>('draft');
  const [aiSnippetId, setAiSnippetId] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [fillSnippet, setFillSnippet] = useState<SnippetItem | null>(null);
  const [editingSession, setEditingSession] = useState<SessionLog | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [syncingFx, setSyncingFx] = useState(false);
  const [sampleBannerDismissed, setSampleBannerDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(SAMPLE_BANNER_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [confirmClearSamples, setConfirmClearSamples] = useState(false);

  // Optional Firebase Auth / Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [cloudStatus, setCloudStatus] = useState<'idle' | 'syncing' | 'error'>('idle');
  const [liveConnected, setLiveConnected] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const snippetSearchRef = useRef<HTMLInputElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Track reminder & sprint thresholds so each fires once per cycle/snooze
  const breakFiredRef = useRef(false);
  const breakSnoozeUntilRef = useRef(0);
  const idleFiredRef = useRef(false);
  const idleSnoozeUntilRef = useRef(0);
  const lastSprintCycleRef = useRef(0);

  // Debounced settings sync ref
  const settingsSyncTimerRef = useRef<number | null>(null);
  const skipInitialPullUidRef = useRef<string | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (
      text: string,
      tone: ToastMessage['tone'] = 'success',
      action?: { label: string; onClick: () => void }
    ) => {
      const id = makeId('tst');
      setToasts((prev) => [
        ...prev.slice(-2),
        {
          id,
          text,
          tone,
          actionLabel: action?.label,
          onAction: action?.onClick,
        },
      ]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, action ? 6500 : 2800);
    },
    []
  );

  // Persist to localStorage on every state update (instant offline-first layer)
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Helper to safely run targeted cloud sync without breaking local UX
  const runCloudTask = useCallback(
    async (task: (uid: string) => Promise<void>) => {
      if (!user) return;
      setCloudStatus('syncing');
      try {
        await task(user.uid);
        setLastSyncedAt(new Date().toISOString());
        setCloudStatus('idle');
      } catch {
        setCloudStatus('error');
      }
    },
    [user]
  );

  // Pull workspace helper (merges remote & local by ID using updatedAt LWW)
  const pullFromCloud = useCallback(
    async (uid: string, quietIfEmpty = false) => {
      setCloudStatus('syncing');
      try {
        const snap = await pullCloudWorkspace(uid);
        if (snap.hasRemoteData) {
          setState((prev) => mergeCloudAndLocalWorkspace(prev, snap));
          setLastSyncedAt(new Date().toISOString());
          if (!quietIfEmpty) pushToast('Merged latest data from cloud', 'success');
        } else if (!quietIfEmpty) {
          pushToast('Cloud workspace is empty yet', 'info', {
            label: 'Upload Local',
            onClick: () => {
              void (async () => {
                setCloudStatus('syncing');
                try {
                  const count = await pushFullWorkspace(uid, stateRef.current);
                  setLastSyncedAt(new Date().toISOString());
                  setCloudStatus('idle');
                  pushToast(`Uploaded ${count} records to cloud`, 'success');
                } catch {
                  setCloudStatus('error');
                  pushToast('Upload failed — check connection', 'warning');
                }
              })();
            },
          });
        }
        setCloudStatus('idle');
      } catch {
        setCloudStatus('error');
        pushToast('Cloud sync failed — working locally', 'warning');
      }
    },
    [pushToast]
  );

  // Auto-merge fresh cloud changes whenever the device reconnects online
  useEffect(() => {
    const onOnline = () => {
      if (user) void pullFromCloud(user.uid, true);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [user, pullFromCloud]);

  // Subscribe to Firebase Auth changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (nextUser && skipInitialPullUidRef.current !== nextUser.uid) {
        skipInitialPullUidRef.current = nextUser.uid;
        void pullFromCloud(nextUser.uid, false);
      } else if (!nextUser) {
        skipInitialPullUidRef.current = null;
        setCloudStatus('idle');
        setLiveConnected(false);
      }
    });
    return unsubscribe;
  }, [pullFromCloud]);

  // Live real-time cross-device Firestore listeners when signed in
  useEffect(() => {
    if (!user) {
      setLiveConnected(false);
      return;
    }
    const touch = () => {
      setLiveConnected(true);
      setLastSyncedAt(new Date().toISOString());
    };
    const unsubscribe = subscribeToCloudWorkspace(user.uid, {
      onSettings: (remoteSettings) => {
        touch();
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            ...remoteSettings,
            nextInvoiceSeq: Math.max(
              prev.settings.nextInvoiceSeq,
              typeof remoteSettings.nextInvoiceSeq === 'number'
                ? remoteSettings.nextInvoiceSeq
                : prev.settings.nextInvoiceSeq
            ),
          },
        }));
      },
      onSessions: (remote) => {
        touch();
        setState((prev) => ({
          ...prev,
          sessions: mergeById(prev.sessions, remote, (a, b) =>
            b.endedAt.localeCompare(a.endedAt)
          ),
        }));
      },
      onSnippets: (remote) => {
        touch();
        setState((prev) => ({
          ...prev,
          snippets: mergeById(prev.snippets, remote),
        }));
      },
      onPlatforms: (remote) => {
        touch();
        setState((prev) => ({
          ...prev,
          platforms: mergeById(prev.platforms, remote),
        }));
      },
      onSkills: (remote) => {
        touch();
        setState((prev) => ({
          ...prev,
          skills: mergeById(prev.skills, remote),
        }));
      },
      onExpenses: (remote) => {
        touch();
        setState((prev) => ({
          ...prev,
          expenses: mergeById(prev.expenses, remote, (a, b) =>
            b.date.localeCompare(a.date)
          ),
        }));
      },
      onChecklist: (remote) => {
        touch();
        setState((prev) => ({
          ...prev,
          checklist: mergeById(prev.checklist, remote),
        }));
      },
      onInvoices: (remote) => {
        touch();
        setState((prev) => ({
          ...prev,
          invoices: mergeById(prev.invoices, remote, (a, b) =>
            b.issuedDate.localeCompare(a.issuedDate)
          ),
        }));
      },
      onClientProfiles: (remote) => {
        touch();
        setState((prev) => ({
          ...prev,
          clientProfiles: mergeById(prev.clientProfiles, remote, (a, b) =>
            a.name.localeCompare(b.name)
          ),
        }));
      },
      onError: () => {
        setLiveConnected(false);
        setCloudStatus('error');
      },
    });
    return () => {
      unsubscribe();
      setLiveConnected(false);
    };
  }, [user]);

  // Debounced cloud sync for settings changes when signed in
  const scheduleSettingsSync = useCallback(
    (nextSettings: AppSettings) => {
      if (!user) return;
      if (settingsSyncTimerRef.current) {
        window.clearTimeout(settingsSyncTimerRef.current);
      }
      settingsSyncTimerRef.current = window.setTimeout(() => {
        void runCloudTask((uid) => syncSettingsDoc(uid, nextSettings));
      }, 1200);
    },
    [user, runCloudTask]
  );

  // Live 1-second tick only when timer is running or paused
  useEffect(() => {
    if (state.timer.status === 'idle') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.timer.status]);

  // Compute live active & idle seconds accurately from timestamps
  const activeMs =
    state.timer.accumulatedActiveMs +
    (state.timer.status === 'running' && state.timer.activeStartedAtMs
      ? Math.max(0, nowMs - state.timer.activeStartedAtMs)
      : 0);
  const idleMs =
    state.timer.accumulatedIdleMs +
    (state.timer.status === 'paused' && state.timer.idleStartedAtMs
      ? Math.max(0, nowMs - state.timer.idleStartedAtMs)
      : 0);

  const activeSeconds = Math.floor(activeMs / 1000);
  const idleSeconds = Math.floor(idleMs / 1000);

  const liveEarnedUsd = useMemo(() => {
    if (state.timer.payMode === 'hourly') {
      return (activeSeconds / 3600) * state.timer.rateUsd;
    }
    return activeSeconds > 0 ? state.timer.rateUsd * state.timer.taskCount : 0;
  }, [
    state.timer.payMode,
    state.timer.rateUsd,
    state.timer.taskCount,
    activeSeconds,
  ]);

  // Live Browser Tab Title Updater
  useEffect(() => {
    if (state.timer.status === 'running') {
      document.title = `${formatClock(activeSeconds)} · ${formatUsd(liveEarnedUsd)} — GigHub`;
    } else if (state.timer.status === 'paused') {
      document.title = `Paused · ${formatClock(activeSeconds)} — GigHub`;
    } else {
      document.title = DEFAULT_TITLE;
    }
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [state.timer.status, activeSeconds, liveEarnedUsd]);

  // Configurable Break & Idle Nudges (uses existing 1s tick)
  useEffect(() => {
    const breakMins = state.settings.breakReminderMinutes;
    if (
      state.timer.status === 'running' &&
      breakMins > 0 &&
      activeSeconds >= breakMins * 60 &&
      !breakFiredRef.current &&
      nowMs >= breakSnoozeUntilRef.current
    ) {
      breakFiredRef.current = true;
      if (state.settings.soundAlerts) playGentleChime();
      if (state.settings.browserNotifications) {
        sendBrowserNotification('Time for a quick break', {
          body: `${breakMins} minutes active on ${state.timer.platform}. Stretch and hydrate.`,
          tag: 'gighub-break',
        });
      }
      pushToast(`Time for a quick break (${breakMins}m active)`, 'info', {
        label: 'Snooze 10m',
        onClick: () => {
          breakSnoozeUntilRef.current = Date.now() + 10 * 60_000;
          breakFiredRef.current = false;
        },
      });
    }

    const idleMins = state.settings.idleNudgeMinutes;
    const currentPausedMs =
      state.timer.status === 'paused' && state.timer.idleStartedAtMs
        ? Math.max(0, nowMs - state.timer.idleStartedAtMs)
        : 0;
    if (
      state.timer.status === 'paused' &&
      idleMins > 0 &&
      currentPausedMs >= idleMins * 60_000 &&
      !idleFiredRef.current &&
      nowMs >= idleSnoozeUntilRef.current
    ) {
      idleFiredRef.current = true;
      if (state.settings.soundAlerts) playGentleChime();
      if (state.settings.browserNotifications) {
        sendBrowserNotification('Timer paused — still working?', {
          body: `Paused for ${idleMins}m on ${state.timer.platform}. Resume or log your shift.`,
          tag: 'gighub-idle',
        });
      }
      pushToast(`Timer paused for ${idleMins}m — resume or log shift?`, 'warning', {
        label: 'Snooze 10m',
        onClick: () => {
          idleSnoozeUntilRef.current = Date.now() + 10 * 60_000;
          idleFiredRef.current = false;
        },
      });
    }

    // Optional Pomodoro sprint completion cue
    if (state.timer.pomodoroEnabled && state.timer.status === 'running') {
      const workMins = state.timer.pomodoroMinutes ?? 25;
      const breakMins = state.timer.pomodoroBreakMinutes ?? 5;
      const completedCycles = Math.floor(activeSeconds / Math.max(60, workMins * 60));
      if (completedCycles > lastSprintCycleRef.current) {
        lastSprintCycleRef.current = completedCycles;
        if (state.settings.soundAlerts) playGentleChime();
        if (state.settings.browserNotifications) {
          sendBrowserNotification(`Sprint #${completedCycles} complete`, {
            body: `Great focus! Take a ${breakMins}m break before starting the next sprint.`,
            tag: 'gighub-sprint',
          });
        }
        pushToast(
          `Sprint #${completedCycles} complete — take a ${breakMins}m break`,
          'success'
        );
      }
    }

    if (state.timer.status === 'running') {
      idleFiredRef.current = false;
    } else if (state.timer.status === 'idle') {
      breakFiredRef.current = false;
      idleFiredRef.current = false;
      breakSnoozeUntilRef.current = 0;
      idleSnoozeUntilRef.current = 0;
      lastSprintCycleRef.current = 0;
    }
  }, [
    nowMs,
    activeSeconds,
    state.timer.status,
    state.timer.platform,
    state.timer.idleStartedAtMs,
    state.timer.pomodoroEnabled,
    state.timer.pomodoroMinutes,
    state.timer.pomodoroBreakMinutes,
    state.settings.breakReminderMinutes,
    state.settings.idleNudgeMinutes,
    state.settings.soundAlerts,
    state.settings.browserNotifications,
    pushToast,
  ]);

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const patchKeys = Object.keys(patch);
      const isLocalOnly =
        patchKeys.length > 0 &&
        patchKeys.every((k) => k === 'browserNotifications' || k === 'fxRates');
      setState((prev) => {
        const nextSettings = { ...prev.settings, ...patch };
        if (!isLocalOnly) {
          scheduleSettingsSync(nextSettings);
        }
        return { ...prev, settings: nextSettings };
      });
    },
    [scheduleSettingsSync]
  );

  const handleSyncFx = useCallback(async () => {
    setSyncingFx(true);
    try {
      const { rate, rates, syncedAt } = await fetchLiveUsdToKes();
      updateSettings({ usdToKes: rate, fxRates: rates, fxLastSyncedAt: syncedAt });
      pushToast(
        `FX updated: 1 USD = ${rate.toFixed(2)} KES · ${rates.EUR.toFixed(3)} EUR · ${rates.GBP.toFixed(3)} GBP`,
        'success'
      );
    } catch {
      pushToast('Could not fetch live FX rates — edit manually', 'warning');
    } finally {
      setSyncingFx(false);
    }
  }, [updateSettings, pushToast]);

  const updateTimer = useCallback((patch: Partial<ActiveTimerState>) => {
    setState((prev) => {
      const nextTimer = { ...prev.timer, ...patch };
      const nextRates = { ...prev.settings.lastRatesByPlatform };
      if (typeof patch.rateUsd === 'number') {
        nextRates[nextTimer.platform] = patch.rateUsd;
      }
      return {
        ...prev,
        timer: nextTimer,
        settings: { ...prev.settings, lastRatesByPlatform: nextRates },
      };
    });
  }, []);

  const handlePlatformChange = useCallback((platform: string) => {
    setState((prev) => {
      const matched = prev.platforms.find((p) => p.name === platform);
      const remembered =
        prev.settings.lastRatesByPlatform[platform] ?? matched?.defaultRateUsd;
      return {
        ...prev,
        timer: {
          ...prev.timer,
          platform,
          rateUsd:
            typeof remembered === 'number' ? remembered : prev.timer.rateUsd,
        },
      };
    });
  }, []);

  const handleStartOrResume = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => {
      const t = prev.timer;
      if (t.status === 'running') return prev;
      const addedIdle =
        t.status === 'paused' && t.idleStartedAtMs
          ? Math.max(0, now - t.idleStartedAtMs)
          : 0;
      return {
        ...prev,
        timer: {
          ...t,
          status: 'running',
          sessionStartedAt: t.sessionStartedAt ?? new Date(now).toISOString(),
          activeStartedAtMs: now,
          accumulatedIdleMs: t.accumulatedIdleMs + addedIdle,
          idleStartedAtMs: null,
        },
      };
    });
  }, []);

  const handlePauseIdle = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => {
      const t = prev.timer;
      if (t.status !== 'running') return prev;
      const addedActive = t.activeStartedAtMs
        ? Math.max(0, now - t.activeStartedAtMs)
        : 0;
      return {
        ...prev,
        timer: {
          ...t,
          status: 'paused',
          accumulatedActiveMs: t.accumulatedActiveMs + addedActive,
          activeStartedAtMs: null,
          idleStartedAtMs: now,
        },
      };
    });
  }, []);

  const handleResetTimer = useCallback(() => {
    setState((prev) => ({
      ...prev,
      timer: createIdleTimer(prev.timer.platform, prev.timer.rateUsd, prev.timer),
    }));
    pushToast('Timer reset', 'info');
  }, [pushToast]);

  const handleLogSession = useCallback(() => {
    const now = Date.now();
    const t = state.timer;
    const totalActiveMs =
      t.accumulatedActiveMs +
      (t.status === 'running' && t.activeStartedAtMs
        ? Math.max(0, now - t.activeStartedAtMs)
        : 0);
    const totalIdleMs =
      t.accumulatedIdleMs +
      (t.status === 'paused' && t.idleStartedAtMs
        ? Math.max(0, now - t.idleStartedAtMs)
        : 0);
    const secs = Math.floor(totalActiveMs / 1000);
    const idleSecs = Math.floor(totalIdleMs / 1000);
    if (secs <= 0 && idleSecs <= 0) return;

    const earned =
      t.payMode === 'hourly'
        ? (secs / 3600) * t.rateUsd
        : t.rateUsd * t.taskCount;
    const roundedEarned = Math.round(earned * 100) / 100;
    const platformLabel =
      t.platform === 'Custom'
        ? t.customPlatform.trim() || 'Custom'
        : t.platform;

    const matchedPlatform = state.platforms.find(
      (p) => p.name.toLowerCase() === platformLabel.toLowerCase()
    );
    const feeAtLog =
      matchedPlatform && typeof matchedPlatform.feePercent === 'number'
        ? matchedPlatform.feePercent
        : state.settings.feePercent;
    const nowIso = new Date(now).toISOString();

    const entry: SessionLog = {
      id: makeId('ses'),
      platform: platformLabel,
      taskType: t.taskType,
      payMode: t.payMode,
      rateUsd: t.rateUsd,
      taskCount: t.taskCount,
      activeSeconds: secs,
      idleSeconds: idleSecs,
      earnedUsd: roundedEarned,
      fxRateAtLog: state.settings.usdToKes,
      feePercentAtLog: feeAtLog,
      payoutStatus: 'pending',
      note: t.note.trim(),
      startedAt:
        t.sessionStartedAt ?? new Date(now - totalActiveMs).toISOString(),
      endedAt: nowIso,
      updatedAt: nowIso,
    };

    setState((prev) => ({
      ...prev,
      sessions: [entry, ...prev.sessions],
      timer: createIdleTimer(t.platform, t.rateUsd, t),
    }));
    void runCloudTask((uid) => upsertSessionDoc(uid, entry, true));

    pushToast(
      `Logged ${formatUsd(roundedEarned)} for ${platformLabel}`,
      'success',
      {
        label: 'Undo',
        onClick: () => {
          const ts = new Date().toISOString();
          setState((curr) => ({
            ...curr,
            sessions: curr.sessions.map((s) =>
              s.id === entry.id ? { ...s, deletedAt: ts, updatedAt: ts } : s
            ),
          }));
          void runCloudTask((uid) => removeSessionDoc(uid, entry, ts));
        },
      }
    );
  }, [
    state.timer,
    state.platforms,
    state.settings.usdToKes,
    state.settings.feePercent,
    pushToast,
    runCloudTask,
  ]);

  const handleSaveEditedSession = useCallback(
    (updated: SessionLog) => {
      const stamped: SessionLog = { ...updated, updatedAt: new Date().toISOString() };
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => (s.id === stamped.id ? stamped : s)),
      }));
      void runCloudTask((uid) => upsertSessionDoc(uid, stamped, false));
      pushToast(`Updated ${stamped.platform} session`, 'success');
    },
    [pushToast, runCloudTask]
  );

  const handleUpdatePayoutStatus = useCallback(
    (id: string, status: PayoutStatus) => {
      const target = stateRef.current.sessions.find((s) => s.id === id);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const updated: SessionLog = {
        ...target,
        payoutStatus: status,
        paidAt: status === 'paid' ? nowIso : undefined,
        updatedAt: nowIso,
      };
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => (s.id === id ? updated : s)),
      }));
      void runCloudTask((uid) => upsertSessionDoc(uid, updated, false));
    },
    [runCloudTask]
  );

  const handleMarkPlatformPaid = useCallback(
    (platform: string) => {
      const nowIso = new Date().toISOString();
      const changed: SessionLog[] = [];
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.platform === platform && s.payoutStatus !== 'paid') {
            const u: SessionLog = { ...s, payoutStatus: 'paid', paidAt: nowIso, updatedAt: nowIso };
            changed.push(u);
            return u;
          }
          return s;
        }),
      }));
      if (changed.length > 0) {
        void runCloudTask(async (uid) => {
          await Promise.all(changed.map((u) => upsertSessionDoc(uid, u, false)));
        });
        pushToast(`Marked ${changed.length} ${platform} session(s) as Paid`, 'success');
      }
    },
    [pushToast, runCloudTask]
  );

  const handleDeleteSession = useCallback(
    (id: string) => {
      const removed = stateRef.current.sessions.find((s) => s.id === id && !s.deletedAt);
      if (!removed) return;
      const deletedAt = new Date().toISOString();
      const tombstoned = { ...removed, deletedAt, updatedAt: deletedAt };
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => (s.id === id ? tombstoned : s)),
      }));
      void runCloudTask((uid) => removeSessionDoc(uid, removed, deletedAt));
      pushToast(`Removed ${removed.platform} session`, 'info', {
        label: 'Undo',
        onClick: () => {
          const restored: SessionLog = {
            ...removed,
            deletedAt: undefined,
            updatedAt: new Date().toISOString(),
          };
          setState((curr) => ({
            ...curr,
            sessions: curr.sessions.map((s) => (s.id === id ? restored : s)),
          }));
          void runCloudTask((uid) => upsertSessionDoc(uid, restored, false));
        },
      });
    },
    [pushToast, runCloudTask]
  );

  const handleAddManualSession = useCallback(
    (entry: SessionLog) => {
      setState((prev) => ({
        ...prev,
        sessions: [entry, ...prev.sessions],
      }));
      void runCloudTask((uid) => upsertSessionDoc(uid, entry, true));
      pushToast(`Logged ${formatUsd(entry.earnedUsd)} for ${entry.platform}`, 'success');
    },
    [pushToast, runCloudTask]
  );

  const executeSnippetCopy = useCallback(
    async (snippet: SnippetItem, textToCopy: string) => {
      const ok = await copyToClipboard(textToCopy);
      if (ok) {
        const updated = {
          ...snippet,
          copyCount: snippet.copyCount + 1,
          updatedAt: new Date().toISOString(),
        };
        setState((prev) => ({
          ...prev,
          snippets: prev.snippets.map((s) =>
            s.id === snippet.id ? updated : s
          ),
        }));
        void runCloudTask((uid) => upsertSnippetDoc(uid, updated, false));
        pushToast(`Copied "${snippet.title}"`, 'success');
      } else {
        pushToast('Clipboard access blocked — select text manually', 'warning');
      }
    },
    [pushToast, runCloudTask]
  );

  const handleCopySnippet = useCallback(
    (snippet: SnippetItem) => {
      if (extractSnippetPlaceholders(snippet.content).length > 0) {
        setFillSnippet(snippet);
        return;
      }
      void executeSnippetCopy(snippet, snippet.content);
    },
    [executeSnippetCopy]
  );

  const handleAddSnippet = useCallback(
    (item: SnippetItem) => {
      setState((prev) => ({ ...prev, snippets: [item, ...prev.snippets] }));
      void runCloudTask((uid) => upsertSnippetDoc(uid, item, true));
      pushToast('Snippet saved', 'success');
    },
    [pushToast, runCloudTask]
  );

  const handleUpdateSnippet = useCallback(
    (item: SnippetItem) => {
      setState((prev) => ({
        ...prev,
        snippets: prev.snippets.map((s) => (s.id === item.id ? item : s)),
      }));
      void runCloudTask((uid) => upsertSnippetDoc(uid, item, false));
    },
    [runCloudTask]
  );

  const handleDeleteSnippet = useCallback(
    (id: string) => {
      const removed = stateRef.current.snippets.find((s) => s.id === id && !s.deletedAt);
      if (!removed) return;
      const deletedAt = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        snippets: prev.snippets.map((s) =>
          s.id === id ? { ...s, deletedAt, updatedAt: deletedAt } : s
        ),
      }));
      void runCloudTask((uid) => removeSnippetDoc(uid, removed, deletedAt));
      pushToast(`Deleted "${removed.title}"`, 'info', {
        label: 'Undo',
        onClick: () => {
          const restored: SnippetItem = {
            ...removed,
            deletedAt: undefined,
            updatedAt: new Date().toISOString(),
          };
          setState((curr) => ({
            ...curr,
            snippets: curr.snippets.map((s) => (s.id === id ? restored : s)),
          }));
          void runCloudTask((uid) => upsertSnippetDoc(uid, restored, false));
        },
      });
    },
    [pushToast, runCloudTask]
  );

  const handleAddPlatform = useCallback(
    (item: PlatformItem) => {
      setState((prev) => ({ ...prev, platforms: [item, ...prev.platforms] }));
      void runCloudTask((uid) => upsertPlatformDoc(uid, item, true));
      pushToast(`Added ${item.name}`, 'success');
    },
    [pushToast, runCloudTask]
  );

  const handleUpdatePlatform = useCallback(
    (item: PlatformItem) => {
      setState((prev) => ({
        ...prev,
        platforms: prev.platforms.map((p) => (p.id === item.id ? item : p)),
      }));
      void runCloudTask((uid) => upsertPlatformDoc(uid, item, false));
    },
    [runCloudTask]
  );

  const handleDeletePlatform = useCallback(
    (id: string) => {
      const removed = stateRef.current.platforms.find((p) => p.id === id && !p.deletedAt);
      if (!removed) return;
      const deletedAt = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        platforms: prev.platforms.map((p) =>
          p.id === id ? { ...p, deletedAt, updatedAt: deletedAt } : p
        ),
      }));
      void runCloudTask((uid) => removePlatformDoc(uid, removed, deletedAt));
      pushToast(`Removed ${removed.name}`, 'info', {
        label: 'Undo',
        onClick: () => {
          const restored: PlatformItem = {
            ...removed,
            deletedAt: undefined,
            updatedAt: new Date().toISOString(),
          };
          setState((curr) => ({
            ...curr,
            platforms: curr.platforms.map((p) => (p.id === id ? restored : p)),
          }));
          void runCloudTask((uid) => upsertPlatformDoc(uid, restored, false));
        },
      });
    },
    [pushToast, runCloudTask]
  );

  const handleStartShiftFromPlatform = useCallback(
    (platformName: string, defaultRateUsd: number) => {
      const now = Date.now();
      setNowMs(now);
      setState((prev) => {
        const isIdle = prev.timer.status === 'idle';
        return {
          ...prev,
          timer: {
            ...prev.timer,
            platform: platformName,
            rateUsd: defaultRateUsd,
            ...(isIdle
              ? {
                  status: 'running' as const,
                  sessionStartedAt: new Date(now).toISOString(),
                  activeStartedAtMs: now,
                  idleStartedAtMs: null,
                }
              : {}),
          },
        };
      });
      setView('overview');
      pushToast(`Loaded ${platformName} ($${defaultRateUsd}/hr)`, 'success');
    },
    [pushToast]
  );

  const handleToggleSkill = useCallback(
    (id: string) => {
      const target = stateRef.current.skills.find((s) => s.id === id);
      if (!target) return;
      const updated = {
        ...target,
        completed: !target.completed,
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        skills: prev.skills.map((s) => (s.id === id ? updated : s)),
      }));
      void runCloudTask((uid) => upsertSkillDoc(uid, updated, false));
    },
    [runCloudTask]
  );

  const handleAddSkill = useCallback(
    (item: SkillItem) => {
      const stamped = { ...item, updatedAt: new Date().toISOString() };
      setState((prev) => ({ ...prev, skills: [stamped, ...prev.skills] }));
      void runCloudTask((uid) => upsertSkillDoc(uid, stamped, true));
      pushToast('Milestone added', 'success');
    },
    [pushToast, runCloudTask]
  );

  const handleUpdateSkill = useCallback(
    (item: SkillItem) => {
      const stamped = { ...item, updatedAt: new Date().toISOString() };
      setState((prev) => ({
        ...prev,
        skills: prev.skills.map((s) => (s.id === stamped.id ? stamped : s)),
      }));
      void runCloudTask((uid) => upsertSkillDoc(uid, stamped, false));
      pushToast('Milestone updated', 'success');
    },
    [pushToast, runCloudTask]
  );

  const handleDeleteSkill = useCallback(
    (id: string) => {
      const removed = stateRef.current.skills.find((s) => s.id === id && !s.deletedAt);
      if (!removed) return;
      const deletedAt = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        skills: prev.skills.map((s) =>
          s.id === id ? { ...s, deletedAt, updatedAt: deletedAt } : s
        ),
      }));
      void runCloudTask((uid) => removeSkillDoc(uid, removed, deletedAt));
      pushToast('Milestone removed', 'info', {
        label: 'Undo',
        onClick: () => {
          const restored: SkillItem = {
            ...removed,
            deletedAt: undefined,
            updatedAt: new Date().toISOString(),
          };
          setState((curr) => ({
            ...curr,
            skills: curr.skills.map((s) => (s.id === id ? restored : s)),
          }));
          void runCloudTask((uid) => upsertSkillDoc(uid, restored, false));
        },
      });
    },
    [pushToast, runCloudTask]
  );

  const handleAddExpense = useCallback(
    (item: ExpenseItem) => {
      setState((prev) => ({ ...prev, expenses: [item, ...prev.expenses] }));
      void runCloudTask((uid) => upsertExpenseDoc(uid, item, true));
      pushToast(`Logged expense: ${item.title}`, 'success');
    },
    [pushToast, runCloudTask]
  );

  const handleAddExpenses = useCallback(
    (items: ExpenseItem[]) => {
      if (items.length === 0) return;
      setState((prev) => ({ ...prev, expenses: [...items, ...prev.expenses] }));
      void runCloudTask(async (uid) => {
        await Promise.all(items.map((item) => upsertExpenseDoc(uid, item, true)));
      });
      pushToast(
        `Logged ${items.length} recurring ${items.length === 1 ? 'bill' : 'bills'}`,
        'success'
      );
    },
    [pushToast, runCloudTask]
  );

  const handleUpdateExpense = useCallback(
    (item: ExpenseItem) => {
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((ex) => (ex.id === item.id ? item : ex)),
      }));
      void runCloudTask((uid) => upsertExpenseDoc(uid, item, false));
      pushToast(`Updated ${item.title}`, 'success');
    },
    [pushToast, runCloudTask]
  );

  const handleDeleteExpense = useCallback(
    (id: string) => {
      const removed = stateRef.current.expenses.find((x) => x.id === id && !x.deletedAt);
      if (!removed) return;
      const deletedAt = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((x) =>
          x.id === id ? { ...x, deletedAt, updatedAt: deletedAt } : x
        ),
      }));
      void runCloudTask((uid) => removeExpenseDoc(uid, removed, deletedAt));
      pushToast(`Removed ${removed.title}`, 'info', {
        label: 'Undo',
        onClick: () => {
          const restored: ExpenseItem = {
            ...removed,
            deletedAt: undefined,
            updatedAt: new Date().toISOString(),
          };
          setState((curr) => ({
            ...curr,
            expenses: curr.expenses.map((x) => (x.id === id ? restored : x)),
          }));
          void runCloudTask((uid) => upsertExpenseDoc(uid, restored, false));
        },
      });
    },
    [pushToast, runCloudTask]
  );

  const handleAddChecklist = useCallback(
    (item: ChecklistItem) => {
      setState((prev) => ({ ...prev, checklist: [...prev.checklist, item] }));
      void runCloudTask((uid) => upsertChecklistDoc(uid, item, true));
    },
    [runCloudTask]
  );

  const handleToggleChecklist = useCallback(
    (id: string) => {
      const target = stateRef.current.checklist.find((c) => c.id === id);
      if (!target) return;
      const updated = { ...target, done: !target.done, updatedAt: new Date().toISOString() };
      setState((prev) => ({
        ...prev,
        checklist: prev.checklist.map((c) => (c.id === id ? updated : c)),
      }));
      void runCloudTask((uid) => upsertChecklistDoc(uid, updated, false));
    },
    [runCloudTask]
  );

  const handleDeleteChecklist = useCallback(
    (id: string) => {
      const removed = stateRef.current.checklist.find((c) => c.id === id && !c.deletedAt);
      if (!removed) return;
      const deletedAt = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        checklist: prev.checklist.map((c) =>
          c.id === id ? { ...c, deletedAt, updatedAt: deletedAt } : c
        ),
      }));
      void runCloudTask((uid) => removeChecklistDoc(uid, removed, deletedAt));
    },
    [runCloudTask]
  );

  const handleSaveInvoice = useCallback(
    (invoice: SavedInvoice, isNew: boolean) => {
      setState((prev) => ({
        ...prev,
        invoices: isNew
          ? [invoice, ...prev.invoices]
          : prev.invoices.map((inv) => (inv.id === invoice.id ? invoice : inv)),
      }));
      void runCloudTask((uid) => upsertInvoiceDoc(uid, invoice, isNew));
      pushToast(
        isNew ? `Saved ${invoice.invoiceNumber}` : `Updated ${invoice.invoiceNumber}`,
        'success'
      );
    },
    [pushToast, runCloudTask]
  );

  const handleUpdateInvoiceStatus = useCallback(
    (id: string, status: InvoiceStatus, markSessionsPaid = false) => {
      const target = stateRef.current.invoices.find((inv) => inv.id === id);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const updatedInv: SavedInvoice = {
        ...target,
        status,
        paidAt: status === 'paid' ? nowIso : undefined,
        updatedAt: nowIso,
      };
      const updatedSessions: SessionLog[] = [];
      setState((prev) => ({
        ...prev,
        invoices: prev.invoices.map((inv) => (inv.id === id ? updatedInv : inv)),
        sessions: markSessionsPaid
          ? prev.sessions.map((s) => {
              if (target.sessionIds.includes(s.id) && s.payoutStatus !== 'paid') {
                const us: SessionLog = {
                  ...s,
                  payoutStatus: 'paid',
                  paidAt: nowIso,
                  updatedAt: nowIso,
                };
                updatedSessions.push(us);
                return us;
              }
              return s;
            })
          : prev.sessions,
      }));
      void runCloudTask(async (uid) => {
        await upsertInvoiceDoc(uid, updatedInv, false);
        if (updatedSessions.length > 0) {
          await Promise.all(updatedSessions.map((us) => upsertSessionDoc(uid, us, false)));
        }
      });
      pushToast(
        markSessionsPaid && updatedSessions.length > 0
          ? `${target.invoiceNumber} marked Paid (+${updatedSessions.length} session(s))`
          : `${target.invoiceNumber} set to ${status}`,
        'success'
      );
    },
    [pushToast, runCloudTask]
  );

  const handleDeleteInvoice = useCallback(
    (id: string) => {
      const removed = stateRef.current.invoices.find((inv) => inv.id === id && !inv.deletedAt);
      if (!removed) return;
      const deletedAt = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        invoices: prev.invoices.map((inv) =>
          inv.id === id ? { ...inv, deletedAt, updatedAt: deletedAt } : inv
        ),
      }));
      void runCloudTask((uid) => removeInvoiceDoc(uid, removed, deletedAt));
      pushToast(`Deleted ${removed.invoiceNumber}`, 'info', {
        label: 'Undo',
        onClick: () => {
          const restored: SavedInvoice = {
            ...removed,
            deletedAt: undefined,
            updatedAt: new Date().toISOString(),
          };
          setState((curr) => ({
            ...curr,
            invoices: curr.invoices.map((inv) => (inv.id === id ? restored : inv)),
          }));
          void runCloudTask((uid) => upsertInvoiceDoc(uid, restored, false));
        },
      });
    },
    [pushToast, runCloudTask]
  );

  const handleSaveClientProfile = useCallback(
    (profile: ClientProfile, isNew: boolean) => {
      setState((prev) => ({
        ...prev,
        clientProfiles: isNew
          ? [profile, ...prev.clientProfiles]
          : prev.clientProfiles.map((cp) => (cp.id === profile.id ? profile : cp)),
      }));
      void runCloudTask((uid) => upsertClientProfileDoc(uid, profile, isNew));
      pushToast(
        isNew ? `Saved client profile "${profile.name}"` : `Updated "${profile.name}"`,
        'success'
      );
    },
    [pushToast, runCloudTask]
  );

  const handleDeleteClientProfile = useCallback(
    (id: string) => {
      const removed = stateRef.current.clientProfiles.find(
        (cp) => cp.id === id && !cp.deletedAt
      );
      if (!removed) return;
      const deletedAt = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        clientProfiles: prev.clientProfiles.map((cp) =>
          cp.id === id ? { ...cp, deletedAt, updatedAt: deletedAt } : cp
        ),
      }));
      void runCloudTask((uid) => removeClientProfileDoc(uid, removed, deletedAt));
      pushToast(`Deleted profile "${removed.name}"`, 'info', {
        label: 'Undo',
        onClick: () => {
          const restored: ClientProfile = {
            ...removed,
            deletedAt: undefined,
            updatedAt: new Date().toISOString(),
          };
          setState((curr) => ({
            ...curr,
            clientProfiles: curr.clientProfiles.map((cp) => (cp.id === id ? restored : cp)),
          }));
          void runCloudTask((uid) => upsertClientProfileDoc(uid, restored, false));
        },
      });
    },
    [pushToast, runCloudTask]
  );

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      pushToast('Signed in with Google', 'success');
    } catch {
      pushToast('Google sign-in cancelled or blocked', 'warning');
    }
  }, [pushToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutFromCloud();
      pushToast('Signed out — local data kept safely', 'info');
    } catch {
      pushToast('Sign out failed', 'warning');
    }
  }, [pushToast]);

  const handleExportJson = useCallback(() => {
    const file = exportJsonBackup(state);
    pushToast(`Saved ${file}`, 'success');
  }, [state, pushToast]);

  const handleExportCsv = useCallback(() => {
    const file = exportSessionsCsv(state.sessions.filter((s) => !s.deletedAt));
    pushToast(`Exported ${file}`, 'success');
  }, [state.sessions, pushToast]);

  const handleExportExpensesCsv = useCallback(() => {
    const file = exportExpensesCsv(state.expenses.filter((x) => !x.deletedAt));
    pushToast(`Exported ${file}`, 'success');
  }, [state.expenses, pushToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const typing =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        if (fillSnippet) setFillSnippet(null);
        else if (aiOpen) setAiOpen(false);
        else if (searchOpen) setSearchOpen(false);
        else if (wrapOpen) setWrapOpen(false);
        else if (editingSession) setEditingSession(null);
        else if (taxStatementOpen) setTaxStatementOpen(false);
        else if (invoiceOpen) setInvoiceOpen(false);
        else if (dataOpen) setDataOpen(false);
        else if (focusMode) setFocusMode(false);
        return;
      }

      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === ' ') {
        e.preventDefault();
        if (state.timer.status === 'running') {
          handlePauseIdle();
        } else {
          handleStartOrResume();
        }
      } else if (e.key.toLowerCase() === 'l') {
        if (activeSeconds > 0 || idleSeconds > 0) {
          e.preventDefault();
          handleLogSession();
        }
      } else if (e.key === '1') {
        setView('overview');
      } else if (e.key === '2') {
        setView('snippets');
      } else if (e.key === '3') {
        setView('platforms');
      } else if (e.key === '4') {
        setView('skills');
      } else if (e.key === '5') {
        setView('logs');
      } else if (e.key === '/') {
        e.preventDefault();
        setView('snippets');
        window.setTimeout(() => snippetSearchRef.current?.focus(), 30);
      } else if (e.key === '?') {
        e.preventDefault();
        setDataOpen((v) => !v);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    dataOpen,
    invoiceOpen,
    taxStatementOpen,
    wrapOpen,
    searchOpen,
    aiOpen,
    fillSnippet,
    focusMode,
    editingSession,
    state.timer.status,
    activeSeconds,
    idleSeconds,
    handlePauseIdle,
    handleStartOrResume,
    handleLogSession,
  ]);

  const openAI = useCallback((mode: AIHelperMode, snippetId?: string) => {
    setAiMode(mode);
    setAiSnippetId(snippetId ?? null);
    setAiOpen(true);
  }, []);

  // Non-deleted active slices for UI rendering, KPIs, search, invoices & exports
  const activeSessions = useMemo(
    () => state.sessions.filter((s) => !s.deletedAt),
    [state.sessions]
  );
  const activeSnippets = useMemo(
    () => state.snippets.filter((s) => !s.deletedAt),
    [state.snippets]
  );
  const activePlatformItems = useMemo(
    () => state.platforms.filter((p) => !p.deletedAt),
    [state.platforms]
  );
  const activeSkills = useMemo(
    () => state.skills.filter((s) => !s.deletedAt),
    [state.skills]
  );
  const activeExpenses = useMemo(
    () => state.expenses.filter((x) => !x.deletedAt),
    [state.expenses]
  );
  const activeChecklist = useMemo(
    () => state.checklist.filter((c) => !c.deletedAt),
    [state.checklist]
  );
  const activeInvoices = useMemo(
    () => state.invoices.filter((inv) => !inv.deletedAt),
    [state.invoices]
  );
  const activeClientProfiles = useMemo(
    () => state.clientProfiles.filter((cp) => !cp.deletedAt),
    [state.clientProfiles]
  );
  const activeRecordCount =
    activeSessions.length +
    activeSnippets.length +
    activePlatformItems.length +
    activeSkills.length +
    activeExpenses.length +
    activeChecklist.length +
    activeInvoices.length +
    activeClientProfiles.length;

  const sampleRecordCount = useMemo(() => {
    const count = (arr: { id: string }[]) =>
      arr.reduce((sum, item) => sum + (isSampleRecordId(item.id) ? 1 : 0), 0);
    return (
      count(activeSessions) +
      count(activeSnippets) +
      count(activePlatformItems) +
      count(activeSkills) +
      count(activeExpenses) +
      count(activeChecklist)
    );
  }, [
    activeSessions,
    activeSnippets,
    activePlatformItems,
    activeSkills,
    activeExpenses,
    activeChecklist,
  ]);

  const dismissSampleBanner = useCallback(() => {
    setSampleBannerDismissed(true);
    setConfirmClearSamples(false);
    try {
      window.localStorage.setItem(SAMPLE_BANNER_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleClearSampleData = useCallback(() => {
    const curr = stateRef.current;
    const removedSessions = curr.sessions.filter((s) => !s.deletedAt && isSampleRecordId(s.id));
    const removedSnippets = curr.snippets.filter((s) => !s.deletedAt && isSampleRecordId(s.id));
    const removedPlatforms = curr.platforms.filter((p) => !p.deletedAt && isSampleRecordId(p.id));
    const removedSkills = curr.skills.filter((s) => !s.deletedAt && isSampleRecordId(s.id));
    const removedExpenses = curr.expenses.filter((e) => !e.deletedAt && isSampleRecordId(e.id));
    const removedChecklist = curr.checklist.filter((c) => !c.deletedAt && isSampleRecordId(c.id));

    const totalRemoved =
      removedSessions.length +
      removedSnippets.length +
      removedPlatforms.length +
      removedSkills.length +
      removedExpenses.length +
      removedChecklist.length;
    if (totalRemoved === 0) return;

    const deletedAt = new Date().toISOString();
    const markRemoved = <T extends { id: string; deletedAt?: string; updatedAt?: string }>(
      list: T[]
    ): T[] =>
      list.map((item) =>
        !item.deletedAt && isSampleRecordId(item.id)
          ? { ...item, deletedAt, updatedAt: deletedAt }
          : item
      );

    setState((prev) => ({
      ...prev,
      sessions: markRemoved(prev.sessions),
      snippets: markRemoved(prev.snippets),
      platforms: markRemoved(prev.platforms),
      skills: markRemoved(prev.skills),
      expenses: markRemoved(prev.expenses),
      checklist: markRemoved(prev.checklist),
    }));
    setConfirmClearSamples(false);

    if (user) {
      void runCloudTask(async (uid) => {
        await Promise.all([
          ...removedSessions.map((s) => removeSessionDoc(uid, s, deletedAt)),
          ...removedSnippets.map((s) => removeSnippetDoc(uid, s, deletedAt)),
          ...removedPlatforms.map((p) => removePlatformDoc(uid, p, deletedAt)),
          ...removedSkills.map((s) => removeSkillDoc(uid, s, deletedAt)),
          ...removedExpenses.map((e) => removeExpenseDoc(uid, e, deletedAt)),
          ...removedChecklist.map((c) => removeChecklistDoc(uid, c, deletedAt)),
        ]);
      });
    }

    pushToast(`Cleared ${totalRemoved} sample items`, 'info', {
      label: 'Undo',
      onClick: () => {
        const nowIso = new Date().toISOString();
        const restoreMap = <T extends { id: string }>(removed: T[]) =>
          new Map(removed.map((item) => [item.id, item]));
        const sMap = restoreMap(removedSessions);
        const snMap = restoreMap(removedSnippets);
        const pMap = restoreMap(removedPlatforms);
        const skMap = restoreMap(removedSkills);
        const eMap = restoreMap(removedExpenses);
        const cMap = restoreMap(removedChecklist);

        const applyRestore = <T extends { id: string; deletedAt?: string; updatedAt?: string }>(
          list: T[],
          map: Map<string, T>
        ): T[] =>
          list.map((item) => {
            const orig = map.get(item.id);
            return orig ? { ...orig, deletedAt: undefined, updatedAt: nowIso } : item;
          });

        setState((prev) => ({
          ...prev,
          sessions: applyRestore(prev.sessions, sMap),
          snippets: applyRestore(prev.snippets, snMap),
          platforms: applyRestore(prev.platforms, pMap),
          skills: applyRestore(prev.skills, skMap),
          expenses: applyRestore(prev.expenses, eMap),
          checklist: applyRestore(prev.checklist, cMap),
        }));

        if (user) {
          void runCloudTask(async (uid) => {
            await Promise.all([
              ...removedSessions.map((s) =>
                upsertSessionDoc(uid, { ...s, deletedAt: undefined, updatedAt: nowIso }, false)
              ),
              ...removedSnippets.map((s) =>
                upsertSnippetDoc(uid, { ...s, deletedAt: undefined, updatedAt: nowIso }, false)
              ),
              ...removedPlatforms.map((p) =>
                upsertPlatformDoc(uid, { ...p, deletedAt: undefined, updatedAt: nowIso }, false)
              ),
              ...removedSkills.map((s) =>
                upsertSkillDoc(uid, { ...s, deletedAt: undefined, updatedAt: nowIso }, false)
              ),
              ...removedExpenses.map((e) =>
                upsertExpenseDoc(uid, { ...e, deletedAt: undefined, updatedAt: nowIso }, false)
              ),
              ...removedChecklist.map((c) =>
                upsertChecklistDoc(uid, { ...c, deletedAt: undefined, updatedAt: nowIso }, false)
              ),
            ]);
          });
        }
      },
    });
  }, [pushToast, runCloudTask, user]);

  const metrics = useMemo(
    () => computeTodayWeekMonth(activeSessions),
    [activeSessions]
  );

  const monthExpensesKes = useMemo(() => {
    const start = getStartOfMonth();
    return activeExpenses.reduce((sum, ex) => {
      const d = new Date(`${ex.date}T12:00:00`);
      return !Number.isNaN(d.getTime()) && d >= start ? sum + ex.amountKes : sum;
    }, 0);
  }, [activeExpenses]);

  const { pendingUsd, paidUsd } = useMemo(() => {
    let pending = 0;
    let paid = 0;
    for (const s of activeSessions) {
      if (s.payoutStatus === 'paid') paid += s.earnedUsd;
      else pending += s.earnedUsd;
    }
    return { pendingUsd: pending, paidUsd: paid };
  }, [activeSessions]);

  const platformChoices = useMemo(
    () => activePlatformItems.map((p) => p.name),
    [activePlatformItems]
  );

  const activePlatforms = useMemo(
    () =>
      activePlatformItems
        .filter((p) => p.status === 'Active')
        .map((p) => p.name),
    [activePlatformItems]
  );

  const skillsDone = activeSkills.filter((s) => s.completed).length;
  const skillsTotal = activeSkills.length;
  const skillsPct =
    skillsTotal > 0 ? Math.round((skillsDone / skillsTotal) * 100) : 0;

  return (
    <div className="relative min-h-screen bg-[#07090C] text-[#F8FAFC] flex flex-col overflow-x-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#00A859] focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#04110B] focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Subtle fixed ambient glow layer (Kenyan forest green & muted crimson pools) */}
      <div
        aria-hidden="true"
        className="print:hidden pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="ambient-orb-green absolute -top-44 -left-32 h-[540px] w-[540px] rounded-full bg-[radial-gradient(circle,rgba(0,168,89,0.16),transparent_68%)] blur-3xl" />
        <div className="ambient-orb-crimson absolute -bottom-48 -right-28 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(200,30,50,0.12),transparent_68%)] blur-3xl" />
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 h-[420px] w-[760px] rounded-full bg-[radial-gradient(ellipse,rgba(248,250,252,0.03),transparent_70%)] blur-3xl" />
      </div>

      {/* Whisper-thin 2px Kenyan tri-color hairline along the top edge */}
      <div className="print:hidden kenya-hairline fixed inset-x-0 top-0 z-40 h-[2px]" aria-hidden="true" />

      {/* Top Bar Contract: 1-row, 3 zones (hidden in compact focus mode) */}
      {!focusMode && (
        <header className="print:hidden sticky top-0 z-30 h-14 border-b border-white/[0.08] bg-[#07090C]/70 backdrop-blur-xl">
          <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between gap-6 px-4 sm:px-6">
            {/* Zone 1: Brand wordmark */}
            <button
              type="button"
              onClick={() => setView('overview')}
              className="font-display text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              GigHub
            </button>

            {/* Zone 2: Primary nav links (single-line) */}
            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-6"
            >
              {NAV_ITEMS.map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setView(item.id)}
                    className={`relative py-4 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'text-[#F8FAFC]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span
                        className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-[#00A859] to-[#34D399]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: 1 Primary action */}
            <button
              type="button"
              onClick={() => setDataOpen(true)}
              className="btn-press inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.1] whitespace-nowrap shrink-0"
            >
              <Database className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
              <span>{user ? 'Sync & Data' : 'Data & Backup'}</span>
            </button>
          </div>
        </header>
      )}

      <div className="print:hidden relative z-20">
        <OfflineIndicator />
        {!focusMode && !sampleBannerDismissed && sampleRecordCount > 0 && (
          <div
            role="region"
            aria-label="Starter sample data notice"
            className="border-b border-white/[0.08] bg-[#0B1217]/85 backdrop-blur-md"
          >
            <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
              <p className="text-[#CBD5E1]">
                Showing <span className="font-mono tabular-nums text-[#F8FAFC]">{sampleRecordCount}</span>{' '}
                starter sample items so you can explore right away. Clear them anytime without affecting your own logs.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmClearSamples) {
                      setConfirmClearSamples(true);
                      window.setTimeout(() => setConfirmClearSamples(false), 3500);
                      return;
                    }
                    handleClearSampleData();
                  }}
                  className={`btn-press rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    confirmClearSamples
                      ? 'border-[#F59E0B]/60 bg-[#F59E0B]/20 text-[#FDE68A]'
                      : 'border-[#00A859]/40 bg-[#00A859]/12 text-[#6EE7B7] hover:bg-[#00A859]/20'
                  }`}
                >
                  {confirmClearSamples ? 'Confirm Clear Samples' : 'Clear sample data'}
                </button>
                <button
                  type="button"
                  onClick={dismissSampleBanner}
                  aria-label="Dismiss sample data banner"
                  className="btn-press rounded-md p-1 text-[#94A3B8] hover:bg-white/[0.08] hover:text-[#F8FAFC]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main Content */}
      <main
        id="main-content"
        tabIndex={-1}
        key={focusMode ? 'focus' : view}
        className={`relative z-10 view-enter mx-auto w-full flex-1 px-4 py-5 sm:px-6 sm:py-6 focus:outline-none ${
          focusMode
            ? 'max-w-2xl pb-[calc(2rem+env(safe-area-inset-bottom))]'
            : 'max-w-[1360px] pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-10'
        } ${invoiceOpen || taxStatementOpen ? 'print:hidden' : ''}`}
      >
        {focusMode ? (
          <div className="flex flex-col gap-4">
            <ShiftTimer
              timer={state.timer}
              activeSeconds={activeSeconds}
              idleSeconds={idleSeconds}
              liveEarnedUsd={liveEarnedUsd}
              settings={state.settings}
              platformChoices={platformChoices}
              activePlatforms={activePlatforms}
              onStartOrResume={handleStartOrResume}
              onPauseIdle={handlePauseIdle}
              onReset={handleResetTimer}
              onLogSession={handleLogSession}
              onUpdateTimer={updateTimer}
              onPlatformChange={handlePlatformChange}
              focusMode
              onToggleFocusMode={() => setFocusMode(false)}
            />
            <QuickSnippetsTray
              snippets={activeSnippets}
              onCopy={handleCopySnippet}
              onOpenAll={() => {
                setFocusMode(false);
                setView('snippets');
              }}
            />
          </div>
        ) : (
          <>
            {view === 'overview' && (
              <div className="flex flex-col gap-5">
                <EarningsBar
                  today={metrics.today}
                  week={metrics.week}
                  month={metrics.month}
                  monthExpensesKes={monthExpensesKes}
                  pendingUsd={pendingUsd}
                  paidUsd={paidUsd}
                  settings={state.settings}
                  syncingFx={syncingFx}
                  onSyncFx={handleSyncFx}
                  onUpdateSettings={updateSettings}
                  liveEarnedUsd={liveEarnedUsd}
                  liveActiveSeconds={activeSeconds}
                />

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  <div className="xl:col-span-7 flex flex-col gap-5">
                    <ShiftTimer
                      timer={state.timer}
                      activeSeconds={activeSeconds}
                      idleSeconds={idleSeconds}
                      liveEarnedUsd={liveEarnedUsd}
                      settings={state.settings}
                      platformChoices={platformChoices}
                      activePlatforms={activePlatforms}
                      onStartOrResume={handleStartOrResume}
                      onPauseIdle={handlePauseIdle}
                      onReset={handleResetTimer}
                      onLogSession={handleLogSession}
                      onUpdateTimer={updateTimer}
                      onPlatformChange={handlePlatformChange}
                      focusMode={false}
                      onToggleFocusMode={() => setFocusMode(true)}
                    />
                    <RecentSessions
                      sessions={activeSessions}
                      settings={state.settings}
                      onViewAll={() => setView('logs')}
                      onEdit={setEditingSession}
                      onDelete={handleDeleteSession}
                      onOpenInsights={() => openAI('summary')}
                    />
                  </div>

                  <div className="xl:col-span-5 flex flex-col gap-5">
                    <EarningsChart
                      sessions={activeSessions}
                      settings={state.settings}
                      liveEarnedUsd={liveEarnedUsd}
                      liveActiveSeconds={activeSeconds}
                    />

                    <DailyChecklistCard
                      items={activeChecklist}
                      onToggle={handleToggleChecklist}
                      onAdd={handleAddChecklist}
                      onDelete={handleDeleteChecklist}
                      onOpenWrap={() => setWrapOpen(true)}
                    />

                    <QuickSnippetsTray
                      snippets={activeSnippets}
                      onCopy={handleCopySnippet}
                      onOpenAll={() => setView('snippets')}
                    />

                    <section
                      aria-label="Workspace quick actions"
                      className="glass-panel rounded-xl p-4 sm:p-5 flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-semibold text-[#F8FAFC]">
                          Upskilling Roadmap
                        </h2>
                        <button
                          type="button"
                          onClick={() => setView('skills')}
                          className="text-xs font-medium text-[#34D399] hover:text-[#6EE7B7] whitespace-nowrap shrink-0"
                        >
                          Open checklist
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                        <span>Milestones completed</span>
                        <span className="font-mono tabular-nums text-[#F8FAFC]">
                          {skillsDone} / {skillsTotal} ({skillsPct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#00A859] to-[#34D399] origin-left transition-transform duration-200"
                          style={{ transform: `scaleX(${skillsPct / 100})` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#64748B]">
                        <span className="truncate">
                          Next:{' '}
                          <span className="text-[#CBD5E1]">
                            {activeSkills.find((s) => !s.completed)?.title ??
                              'All milestones completed'}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSearchOpen(true)}
                          className="btn-press inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-white/[0.09] shrink-0"
                        >
                          <Search className="h-3 w-3" />
                          <span>Search</span>
                          <kbd className="font-mono text-[10px] text-[#64748B]">Ctrl+K</kbd>
                        </button>
                      </div>
                    </section>
                  </div>
                </div>
              </div>
            )}

            {view === 'snippets' && (
              <SnippetsView
                snippets={activeSnippets}
                searchInputRef={snippetSearchRef}
                onCopy={handleCopySnippet}
                onAdd={handleAddSnippet}
                onUpdate={handleUpdateSnippet}
                onDelete={handleDeleteSnippet}
                onDraftWithAI={(snippetId) => openAI('draft', snippetId)}
              />
            )}

            {view === 'platforms' && (
              <Suspense
                fallback={
                  <div className="glass-panel h-48 rounded-xl animate-pulse" aria-label="Loading platforms" />
                }
              >
                <PlatformsView
                  platforms={activePlatformItems}
                  onAdd={handleAddPlatform}
                  onUpdate={handleUpdatePlatform}
                  onDelete={handleDeletePlatform}
                  onStartShift={handleStartShiftFromPlatform}
                />
              </Suspense>
            )}

            {view === 'skills' && (
              <Suspense
                fallback={
                  <div className="glass-panel h-48 rounded-xl animate-pulse" aria-label="Loading skills" />
                }
              >
                <SkillsView
                  skills={activeSkills}
                  onToggle={handleToggleSkill}
                  onAdd={handleAddSkill}
                  onUpdate={handleUpdateSkill}
                  onDelete={handleDeleteSkill}
                />
              </Suspense>
            )}

            {view === 'logs' && (
              <LogsView
                sessions={activeSessions}
                platforms={activePlatformItems}
                expenses={activeExpenses}
                settings={state.settings}
                platformChoices={platformChoices}
                onAddManual={handleAddManualSession}
                onEdit={setEditingSession}
                onUpdatePayoutStatus={handleUpdatePayoutStatus}
                onMarkPlatformPaid={handleMarkPlatformPaid}
                onDelete={handleDeleteSession}
                onAddExpense={handleAddExpense}
                onAddExpenses={handleAddExpenses}
                onUpdateExpense={handleUpdateExpense}
                onDeleteExpense={handleDeleteExpense}
                onExportCsv={handleExportCsv}
                onExportExpensesCsv={handleExportExpensesCsv}
                onOpenInvoice={() => setInvoiceOpen(true)}
                onOpenTaxStatement={() => setTaxStatementOpen(true)}
                onOpenInsights={() => openAI('summary')}
                invoiceCount={activeInvoices.length}
              />
            )}
          </>
        )}
      </main>

      {/* Floating Mobile Search Button */}
      {!focusMode && (
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Search GigHub"
          className="print:hidden md:hidden fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 btn-press flex h-11 w-11 items-center justify-center rounded-full border border-[#00A859]/45 bg-[#0E1614]/90 text-[#34D399] shadow-[0_8px_28px_-6px_rgba(0,168,89,0.55)] backdrop-blur-xl"
        >
          <Search className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      )}

      {/* Mobile Bottom Navigation */}
      {!focusMode && (
        <nav
          aria-label="Mobile navigation"
          className="print:hidden md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.08] bg-[#07090C]/85 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid h-14 grid-cols-5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setView(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                    active ? 'text-[#34D399]' : 'text-[#8FA1B8] hover:text-[#CBD5E1]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {editingSession && (
          <SessionEditModal
            session={editingSession}
            settings={state.settings}
            platformChoices={platformChoices}
            onClose={() => setEditingSession(null)}
            onSave={handleSaveEditedSession}
          />
        )}

        {invoiceOpen && (
          <InvoiceModal
            open={invoiceOpen}
            onClose={() => setInvoiceOpen(false)}
            sessions={activeSessions}
            platforms={activePlatformItems}
            invoices={activeInvoices}
            clientProfiles={activeClientProfiles}
            settings={state.settings}
            syncingFx={syncingFx}
            onSyncFx={handleSyncFx}
            onUpdateSettings={updateSettings}
            onSaveInvoice={handleSaveInvoice}
            onUpdateInvoiceStatus={handleUpdateInvoiceStatus}
            onDeleteInvoice={handleDeleteInvoice}
            onSaveClientProfile={handleSaveClientProfile}
            onDeleteClientProfile={handleDeleteClientProfile}
            onToast={pushToast}
          />
        )}

        {taxStatementOpen && (
          <TaxStatementModal
            open={taxStatementOpen}
            onClose={() => setTaxStatementOpen(false)}
            sessions={activeSessions}
            expenses={activeExpenses}
            platforms={activePlatformItems}
            settings={state.settings}
            onToast={pushToast}
          />
        )}

        {wrapOpen && (
          <EndOfDayModal
            open={wrapOpen}
            onClose={() => setWrapOpen(false)}
            sessions={activeSessions}
            expenses={activeExpenses}
            checklist={activeChecklist}
            settings={state.settings}
            onToast={pushToast}
          />
        )}

        {fillSnippet && (
          <SnippetFillModal
            snippet={fillSnippet}
            onClose={() => setFillSnippet(null)}
            onCopyText={(sn, resolved) => void executeSnippetCopy(sn, resolved)}
          />
        )}

        {searchOpen && (
          <GlobalSearchModal
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
            sessions={activeSessions}
            snippets={activeSnippets}
            platforms={activePlatformItems}
            skills={activeSkills}
            expenses={activeExpenses}
            onNavigate={(v) => {
              setFocusMode(false);
              setView(v);
            }}
            onCopySnippet={handleCopySnippet}
            onEditSession={setEditingSession}
          />
        )}

        {aiOpen && (
          <AIHelperModal
            open={aiOpen}
            mode={aiMode}
            initialSnippetId={aiSnippetId}
            onClose={() => setAiOpen(false)}
            snippets={activeSnippets}
            sessions={activeSessions}
            platforms={activePlatformItems}
            expenses={activeExpenses}
            settings={state.settings}
            onSaveSnippet={handleAddSnippet}
            onToast={pushToast}
          />
        )}

        {dataOpen && (
          <DataModal
            open={dataOpen}
            onClose={() => setDataOpen(false)}
            state={state}
            activeRecordCount={activeRecordCount}
            user={user}
            cloudStatus={cloudStatus}
            liveConnected={liveConnected}
            lastSyncedAt={lastSyncedAt}
            syncingFx={syncingFx}
            onSyncFx={handleSyncFx}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSyncNow={() => {
              if (user) void pullFromCloud(user.uid, false);
            }}
            onPushLocalToCloud={() => {
              if (!user) return;
              void (async () => {
                setCloudStatus('syncing');
                try {
                  const count = await pushFullWorkspace(user.uid, stateRef.current);
                  setLastSyncedAt(new Date().toISOString());
                  setCloudStatus('idle');
                  pushToast(`Uploaded ${count} records to cloud`, 'success');
                } catch {
                  setCloudStatus('error');
                  pushToast('Upload failed — check connection', 'warning');
                }
              })();
            }}
            onUpdateSettings={updateSettings}
            onExportJson={handleExportJson}
            onExportCsv={handleExportCsv}
            onImportState={(next) => {
              setState(next);
              pushToast('Backup restored', 'success');
            }}
            sampleCount={sampleRecordCount}
            onClearSampleData={handleClearSampleData}
            onClearLogs={() => {
              const deletedAt = new Date().toISOString();
              const toDelete = stateRef.current.sessions.filter((s) => !s.deletedAt);
              setState((prev) => ({
                ...prev,
                sessions: prev.sessions.map((s) =>
                  s.deletedAt ? s : { ...s, deletedAt, updatedAt: deletedAt }
                ),
              }));
              if (user && toDelete.length > 0) {
                void runCloudTask(async (uid) => {
                  await Promise.all(
                    toDelete.map((s) => removeSessionDoc(uid, s, deletedAt))
                  );
                });
              }
              pushToast('Earnings logs cleared', 'info');
            }}
            onResetAll={() => {
              setState(createSeedState());
              setSampleBannerDismissed(false);
              try {
                window.localStorage.removeItem(SAMPLE_BANNER_DISMISSED_KEY);
              } catch {
                // Ignore
              }
              pushToast('Demo data restored', 'info');
            }}
          />
        )}
      </Suspense>

      {/* Toast Stack */}
      <div className="print:hidden">
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    </div>
  );
}

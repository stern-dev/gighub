import type {
  ActiveTimerState,
  ChecklistItem,
  ClientProfile,
  ExpenseItem,
  GigHubState,
  PayoutStatus,
  SavedInvoice,
  SessionLog,
} from '../types';
import { createSeedState } from '../data/seedData';

export const STORAGE_KEY = 'gighub_state_v1';

export function createIdleTimer(
  platform = 'DataAnnotation',
  rateUsd = 20,
  prev?: Partial<ActiveTimerState>
): ActiveTimerState {
  return {
    status: 'idle',
    platform,
    customPlatform: '',
    taskType: 'AI Training',
    payMode: 'hourly',
    rateUsd,
    taskCount: 1,
    note: '',
    sessionStartedAt: null,
    accumulatedActiveMs: 0,
    activeStartedAtMs: null,
    accumulatedIdleMs: 0,
    idleStartedAtMs: null,
    pomodoroEnabled: Boolean(prev?.pomodoroEnabled),
    pomodoroMinutes: prev?.pomodoroMinutes ?? 25,
    pomodoroBreakMinutes: prev?.pomodoroBreakMinutes ?? 5,
  };
}

function normalizeSession(raw: SessionLog): SessionLog {
  const validStatus: PayoutStatus =
    raw.payoutStatus === 'paid' ||
    raw.payoutStatus === 'processing' ||
    raw.payoutStatus === 'pending'
      ? raw.payoutStatus
      : 'pending';
  return {
    ...raw,
    payoutStatus: validStatus,
    taskCount: Number.isFinite(raw.taskCount) && raw.taskCount >= 1 ? raw.taskCount : 1,
  };
}

export function loadState(): GigHubState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as Partial<GigHubState>;
    const seed = createSeedState();
    if (!parsed || typeof parsed !== 'object') return seed;

    return {
      version: 3,
      settings: {
        ...seed.settings,
        ...(parsed.settings ?? {}),
        weeklyGoalUsd:
          Number(parsed.settings?.weeklyGoalUsd) >= 0
            ? Number(parsed.settings?.weeklyGoalUsd)
            : seed.settings.weeklyGoalUsd,
        monthlyGoalUsd:
          Number(parsed.settings?.monthlyGoalUsd) >= 0
            ? Number(parsed.settings?.monthlyGoalUsd)
            : seed.settings.monthlyGoalUsd,
        lastRatesByPlatform: {
          ...seed.settings.lastRatesByPlatform,
          ...(parsed.settings?.lastRatesByPlatform ?? {}),
        },
      },
      sessions: Array.isArray(parsed.sessions)
        ? parsed.sessions.map((s) => normalizeSession(s as SessionLog))
        : seed.sessions,
      snippets: Array.isArray(parsed.snippets) ? parsed.snippets : seed.snippets,
      platforms: Array.isArray(parsed.platforms) ? parsed.platforms : seed.platforms,
      skills: Array.isArray(parsed.skills) ? parsed.skills : seed.skills,
      expenses: Array.isArray(parsed.expenses)
        ? (parsed.expenses as ExpenseItem[]).map((e) => ({
            ...e,
            amountKes: Number.isFinite(Number(e.amountKes)) ? Number(e.amountKes) : 0,
            recurring: Boolean(e.recurring),
            note: String(e.note ?? ''),
            updatedAt: e.updatedAt || new Date().toISOString(),
          }))
        : seed.expenses,
      checklist: Array.isArray(parsed.checklist)
        ? (parsed.checklist as ChecklistItem[])
        : seed.checklist,
      invoices: Array.isArray(parsed.invoices)
        ? (parsed.invoices as SavedInvoice[])
        : [],
      clientProfiles: Array.isArray(parsed.clientProfiles)
        ? (parsed.clientProfiles as ClientProfile[])
        : [],
      timer:
        parsed.timer && typeof parsed.timer === 'object'
          ? { ...createIdleTimer(), ...parsed.timer }
          : createIdleTimer(),
    };
  } catch {
    return createSeedState();
  }
}

export function saveState(state: GigHubState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors silently to avoid breaking live timer UI
  }
}

export function validateImportedBackup(data: unknown): GigHubState {
  if (!data || typeof data !== 'object') {
    throw new Error('Backup file must be a valid JSON object.');
  }
  const obj = data as Partial<GigHubState>;
  if (
    !obj.settings ||
    !Array.isArray(obj.sessions) ||
    !Array.isArray(obj.snippets) ||
    !Array.isArray(obj.platforms) ||
    !Array.isArray(obj.skills)
  ) {
    throw new Error(
      'Invalid GigHub backup format. Expected settings, sessions, snippets, platforms, and skills.'
    );
  }
  const seed = createSeedState();
  return {
    version: 3,
    settings: {
      ...seed.settings,
      ...obj.settings,
      usdToKes: Number(obj.settings.usdToKes) > 0 ? Number(obj.settings.usdToKes) : 129,
      dailyGoalUsd:
        Number(obj.settings.dailyGoalUsd) >= 0 ? Number(obj.settings.dailyGoalUsd) : 60,
      weeklyGoalUsd:
        Number(obj.settings.weeklyGoalUsd) >= 0
          ? Number(obj.settings.weeklyGoalUsd)
          : 300,
      monthlyGoalUsd:
        Number(obj.settings.monthlyGoalUsd) >= 0
          ? Number(obj.settings.monthlyGoalUsd)
          : 1200,
      minHourlyRateUsd:
        Number(obj.settings.minHourlyRateUsd) >= 0
          ? Number(obj.settings.minHourlyRateUsd)
          : 15,
      feePercent:
        Number(obj.settings.feePercent) >= 0 && Number(obj.settings.feePercent) < 100
          ? Number(obj.settings.feePercent)
          : 3.5,
      taxReservePercent:
        Number(obj.settings.taxReservePercent) >= 0 &&
        Number(obj.settings.taxReservePercent) <= 80
          ? Number(obj.settings.taxReservePercent)
          : 5.0,
      breakReminderMinutes:
        Number(obj.settings.breakReminderMinutes) >= 0
          ? Number(obj.settings.breakReminderMinutes)
          : 50,
      idleNudgeMinutes:
        Number(obj.settings.idleNudgeMinutes) >= 0
          ? Number(obj.settings.idleNudgeMinutes)
          : 5,
      lastRatesByPlatform: {
        ...seed.settings.lastRatesByPlatform,
        ...(obj.settings.lastRatesByPlatform ?? {}),
      },
    },
    sessions: obj.sessions.map((s) => normalizeSession(s as SessionLog)),
    snippets: obj.snippets,
    platforms: obj.platforms,
    skills: obj.skills,
    expenses: Array.isArray(obj.expenses) ? (obj.expenses as ExpenseItem[]) : [],
    checklist: Array.isArray(obj.checklist) ? (obj.checklist as ChecklistItem[]) : seed.checklist,
    invoices: Array.isArray(obj.invoices) ? (obj.invoices as SavedInvoice[]) : [],
    clientProfiles: Array.isArray(obj.clientProfiles)
      ? (obj.clientProfiles as ClientProfile[])
      : [],
    timer:
      obj.timer && typeof obj.timer === 'object'
        ? { ...createIdleTimer(), ...obj.timer }
        : createIdleTimer(),
  };
}

function downloadBlob(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function todayStamp(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function exportJsonBackup(state: GigHubState): string {
  const filename = `gighub-backup-${todayStamp()}.json`;
  const payload = JSON.stringify(state, null, 2);
  downloadBlob(payload, filename, 'application/json');
  return filename;
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportSessionsCsv(sessions: SessionLog[]): string {
  const headers = [
    'Date',
    'Platform',
    'Task Type',
    'Pay Mode',
    'Rate (USD)',
    'Tasks',
    'Active Hours',
    'Idle Minutes',
    'Earned (USD)',
    'FX Rate (KES)',
    'Fee %',
    'Gross (KES)',
    'Net (KES)',
    'Payout Status',
    'Paid Date',
    'Notes',
  ];

  const rows = sessions.map((s) => {
    const activeHours = s.activeSeconds / 3600;
    const idleMins = s.idleSeconds / 60;
    const grossKes = s.earnedUsd * s.fxRateAtLog;
    const netKes = grossKes * (1 - s.feePercentAtLog / 100);
    return [
      new Date(s.endedAt).toISOString(),
      s.platform,
      s.taskType,
      s.payMode,
      s.rateUsd.toFixed(2),
      s.taskCount,
      activeHours.toFixed(3),
      idleMins.toFixed(1),
      s.earnedUsd.toFixed(2),
      s.fxRateAtLog.toFixed(2),
      s.feePercentAtLog.toFixed(2),
      grossKes.toFixed(2),
      netKes.toFixed(2),
      s.payoutStatus,
      s.paidAt ?? '',
      s.note,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csv = [headers.join(','), ...rows].join('\r\n');
  const filename = `gighub-earnings-${todayStamp()}.csv`;
  downloadBlob(csv, filename, 'text/csv;charset=utf-8;');
  return filename;
}

export function exportExpensesCsv(expenses: ExpenseItem[]): string {
  const headers = ['Date', 'Title', 'Category', 'Amount (KES)', 'Recurring', 'Note'];
  const rows = expenses.map((e) =>
    [e.date, e.title, e.category, e.amountKes.toFixed(2), e.recurring ? 'Yes' : 'No', e.note]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = [headers.join(','), ...rows].join('\r\n');
  const filename = `gighub-expenses-${todayStamp()}.csv`;
  downloadBlob(csv, filename, 'text/csv;charset=utf-8;');
  return filename;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

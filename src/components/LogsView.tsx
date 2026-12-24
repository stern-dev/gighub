import { useMemo, useState } from 'react';
import {
  CheckCheck,
  Download,
  FileText,
  Pencil,
  Plus,
  ReceiptText,
  Repeat,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  PAYOUT_STATUSES,
  PAYOUT_STATUS_LABEL,
  TASK_TYPES,
  type AppSettings,
  type ExpenseCategory,
  type ExpenseItem,
  type PayMode,
  type PayoutStatus,
  type PlatformItem,
  type SessionLog,
  type TaskType,
} from '../types';
import {
  computeExpectedPayoutDate,
  computeWeeklyCashflowForecast,
  formatDurationCompact,
  formatKes,
  formatShortDate,
  formatUsd,
  isSameDay,
  localDateKey,
  makeId,
  summarizeSessions,
  usdToKes,
} from '../utils/format';

const PAYOUT_TEXT: Record<PayoutStatus, string> = {
  pending: 'text-[#F59E0B]',
  processing: 'text-[#60A5FA]',
  paid: 'text-[#34D399]',
};

interface RecentSessionsProps {
  sessions: SessionLog[];
  settings: AppSettings;
  onViewAll: () => void;
  onEdit: (session: SessionLog) => void;
  onDelete: (id: string) => void;
  onOpenInsights?: () => void;
}

export function RecentSessions({
  sessions,
  settings,
  onViewAll,
  onEdit,
  onDelete,
  onOpenInsights,
}: RecentSessionsProps) {
  const recent = [...sessions]
    .sort((a, b) => new Date(b.endedAt).getTime() - new Date(a.endedAt).getTime())
    .slice(0, 5);

  return (
    <section
      aria-label="Recent logged sessions"
      className="glass-panel rounded-xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 border-b border-white/[0.08]">
        <h2 className="text-base font-semibold text-[#F8FAFC]">
          Recent Sessions
        </h2>
        <div className="flex items-center gap-3 shrink-0">
          {onOpenInsights && (
            <button
              type="button"
              onClick={onOpenInsights}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#CBD5E1] hover:text-[#34D399] whitespace-nowrap shrink-0 transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
              AI Summary
            </button>
          )}
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-medium text-[#34D399] hover:text-[#6EE7B7] whitespace-nowrap shrink-0"
          >
            Full log ({sessions.length})
          </button>
        </div>
      </div>

      {recent.length === 0 ? (
        <div className="p-6 text-center text-sm text-[#64748B]">
          No sessions logged yet. Start the timer above and click Log Session.
        </div>
      ) : (
        <div className="divide-y divide-white/[0.07]">
          {recent.map((s) => {
            const effRate =
              s.activeSeconds > 0 ? s.earnedUsd / (s.activeSeconds / 3600) : 0;
            const low =
              s.activeSeconds >= 60 && effRate < settings.minHourlyRateUsd;
            const kes = usdToKes(
              s.earnedUsd,
              settings.usdToKes,
              settings.deductFees,
              s.feePercentAtLog ?? settings.feePercent
            );
            return (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 hover:bg-white/[0.04] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                    <span className="font-medium text-[#F8FAFC] truncate">
                      {s.platform}
                    </span>
                    <span className="text-[#475569]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-[#94A3B8]">{s.taskType}</span>
                    <span className="text-[#475569]" aria-hidden="true">
                      ·
                    </span>
                    <span className={`text-xs font-medium ${PAYOUT_TEXT[s.payoutStatus]}`}>
                      {PAYOUT_STATUS_LABEL[s.payoutStatus]}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#64748B]">
                    <span>{formatShortDate(s.endedAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatDurationCompact(s.activeSeconds)}
                    </span>
                    {effRate > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono tabular-nums ${
                            low ? 'text-[#F59E0B]' : ''
                          }`}
                        >
                          {formatUsd(effRate)}/h
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <div className="text-right mr-1">
                    <div className="font-mono text-sm font-medium text-[#F8FAFC] tabular-nums">
                      {formatUsd(s.earnedUsd)}
                    </div>
                    <div className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                      {formatKes(kes)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEdit(s)}
                    aria-label={`Edit session for ${s.platform}`}
                    className="p-1.5 rounded-md text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.08]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(s.id)}
                    aria-label={`Delete session for ${s.platform}`}
                    className="p-1.5 rounded-md text-[#64748B] hover:text-[#FB7185] hover:bg-[#C81E32]/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface LogsViewProps {
  sessions: SessionLog[];
  platforms: PlatformItem[];
  expenses: ExpenseItem[];
  settings: AppSettings;
  platformChoices: string[];
  onAddManual: (entry: SessionLog) => void;
  onEdit: (session: SessionLog) => void;
  onUpdatePayoutStatus: (id: string, status: PayoutStatus) => void;
  onMarkPlatformPaid: (platform: string) => void;
  onDelete: (id: string) => void;
  onAddExpense: (item: ExpenseItem) => void;
  onAddExpenses?: (items: ExpenseItem[]) => void;
  onUpdateExpense: (item: ExpenseItem) => void;
  onDeleteExpense: (id: string) => void;
  onExportCsv: () => void;
  onExportExpensesCsv: () => void;
  onOpenInvoice: () => void;
  onOpenTaxStatement?: () => void;
  onOpenInsights?: () => void;
  invoiceCount?: number;
}

export function LogsView({
  sessions,
  platforms,
  expenses,
  settings,
  platformChoices,
  onAddManual,
  onEdit,
  onUpdatePayoutStatus,
  onMarkPlatformPaid,
  onDelete,
  onAddExpense,
  onAddExpenses,
  onUpdateExpense,
  onDeleteExpense,
  onExportCsv,
  onExportExpensesCsv,
  onOpenInvoice,
  onOpenTaxStatement,
  onOpenInsights,
  invoiceCount = 0,
}: LogsViewProps) {
  const [range, setRange] = useState<'today' | '7d' | '30d' | 'all'>('30d');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [payoutFilter, setPayoutFilter] = useState<'all' | 'unpaid' | 'paid'>('all');
  const [manualOpen, setManualOpen] = useState(false);

  // Manual session state
  const [mPlatform, setMPlatform] = useState(platformChoices[0] || 'DataAnnotation');
  const [mTaskType, setMTaskType] = useState<TaskType>('AI Training');
  const [mPayMode, setMPayMode] = useState<PayMode>('hourly');
  const [mRate, setMRate] = useState('20');
  const [mMinutes, setMMinutes] = useState('60');
  const [mTasks, setMTasks] = useState('1');
  const [mStatus, setMStatus] = useState<PayoutStatus>('pending');
  const [mNote, setMNote] = useState('');

  // Expense form state
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [exTitle, setExTitle] = useState('');
  const [exCategory, setExCategory] = useState<ExpenseCategory>('Internet');
  const [exAmount, setExAmount] = useState('');
  const [exDate, setExDate] = useState(localDateKey());
  const [exRecurring, setExRecurring] = useState(false);
  const [exNote, setExNote] = useState('');

  const platformMeta = useMemo(() => {
    const map = new Map<string, PlatformItem>();
    for (const p of platforms) {
      map.set(p.name.toLowerCase(), p);
    }
    return map;
  }, [platforms]);

  const getEffectiveFee = (platformName: string, fallbackFee?: number) => {
    const p = platformMeta.get(platformName.toLowerCase());
    if (p && typeof p.feePercent === 'number') return p.feePercent;
    if (typeof fallbackFee === 'number') return fallbackFee;
    return settings.feePercent;
  };

  const now = new Date();
  const filtered = [...sessions]
    .filter((s) => {
      if (platformFilter !== 'All' && s.platform !== platformFilter) {
        return false;
      }
      if (payoutFilter === 'unpaid' && s.payoutStatus === 'paid') return false;
      if (payoutFilter === 'paid' && s.payoutStatus !== 'paid') return false;

      const d = new Date(s.endedAt);
      if (range === 'today') return isSameDay(d, now);
      if (range === '7d') return now.getTime() - d.getTime() <= 7 * 86400_000;
      if (range === '30d') return now.getTime() - d.getTime() <= 30 * 86400_000;
      return true;
    })
    .sort((a, b) => new Date(b.endedAt).getTime() - new Date(a.endedAt).getTime());

  const filteredExpenses = [...expenses]
    .filter((ex) => {
      const d = new Date(`${ex.date}T12:00:00`);
      if (Number.isNaN(d.getTime())) return true;
      if (range === 'today') return isSameDay(d, now);
      if (range === '7d') return now.getTime() - d.getTime() <= 7 * 86400_000;
      if (range === '30d') return now.getTime() - d.getTime() <= 30 * 86400_000;
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const summary = summarizeSessions(filtered);
  const usedPlatforms = Array.from(new Set(sessions.map((s) => s.platform)));

  // Platform breakdown + ROI ranking (net of per-platform fees)
  const platformBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        platform: string;
        usd: number;
        netUsd: number;
        unpaidUsd: number;
        paidUsd: number;
        activeSeconds: number;
        count: number;
        feePct: number;
        holdDays?: number;
      }
    >();
    for (const s of filtered) {
      const pMeta = platformMeta.get(s.platform.toLowerCase());
      const feePct = getEffectiveFee(s.platform, s.feePercentAtLog);
      const netUsd = settings.deductFees ? s.earnedUsd * (1 - feePct / 100) : s.earnedUsd;
      const curr = map.get(s.platform) ?? {
        platform: s.platform,
        usd: 0,
        netUsd: 0,
        unpaidUsd: 0,
        paidUsd: 0,
        activeSeconds: 0,
        count: 0,
        feePct,
        holdDays: pMeta?.holdDays,
      };
      curr.usd += s.earnedUsd;
      curr.netUsd += netUsd;
      if (s.payoutStatus === 'paid') curr.paidUsd += s.earnedUsd;
      else curr.unpaidUsd += s.earnedUsd;
      curr.activeSeconds += s.activeSeconds;
      curr.count += 1;
      map.set(s.platform, curr);
    }
    return Array.from(map.values()).sort((a, b) => b.usd - a.usd);
  }, [filtered, platformMeta, settings.deductFees, settings.feePercent]);

  const platformRoi = useMemo(() => {
    return [...platformBreakdown]
      .filter((r) => r.activeSeconds > 0)
      .map((r) => {
        const hrs = r.activeSeconds / 3600;
        const netHourlyUsd = r.netUsd / hrs;
        return {
          label: r.platform,
          meta: `${formatDurationCompact(r.activeSeconds)} · ${r.feePct}% fee`,
          netHourlyUsd,
          netHourlyKes: netHourlyUsd * settings.usdToKes,
        };
      })
      .sort((a, b) => b.netHourlyUsd - a.netHourlyUsd);
  }, [platformBreakdown, settings.usdToKes]);

  const taskTypeRoi = useMemo(() => {
    const map = new Map<string, { netUsd: number; activeSeconds: number; count: number }>();
    for (const s of filtered) {
      const feePct = getEffectiveFee(s.platform, s.feePercentAtLog);
      const netUsd = settings.deductFees ? s.earnedUsd * (1 - feePct / 100) : s.earnedUsd;
      const curr = map.get(s.taskType) ?? { netUsd: 0, activeSeconds: 0, count: 0 };
      curr.netUsd += netUsd;
      curr.activeSeconds += s.activeSeconds;
      curr.count += 1;
      map.set(s.taskType, curr);
    }
    return Array.from(map.entries())
      .filter(([, v]) => v.activeSeconds > 0)
      .map(([taskType, v]) => {
        const hrs = v.activeSeconds / 3600;
        const netHourlyUsd = v.netUsd / hrs;
        return {
          label: taskType,
          meta: `${v.count} ${v.count === 1 ? 'log' : 'logs'} · ${formatDurationCompact(v.activeSeconds)}`,
          netHourlyUsd,
          netHourlyKes: netHourlyUsd * settings.usdToKes,
        };
      })
      .sort((a, b) => b.netHourlyUsd - a.netHourlyUsd);
  }, [filtered, platformMeta, settings.deductFees, settings.feePercent, settings.usdToKes]);

  const totalNetKesFiltered = platformBreakdown.reduce(
    (sum, row) => sum + row.netUsd * settings.usdToKes,
    0
  );
  const totalExpensesKes = filteredExpenses.reduce((sum, ex) => sum + ex.amountKes, 0);
  const trueNetProfitKes = totalNetKesFiltered - totalExpensesKes;
  const totalTaxReserveKes =
    Math.max(0, trueNetProfitKes) * (settings.taxReservePercent / 100);

  const maxRoi = Math.max(
    1,
    platformRoi[0]?.netHourlyUsd ?? 0,
    taskTypeRoi[0]?.netHourlyUsd ?? 0
  );

  const cashflowForecast = useMemo(
    () =>
      computeWeeklyCashflowForecast(
        sessions,
        platformMeta,
        settings.usdToKes,
        settings.deductFees,
        settings.feePercent
      ),
    [sessions, platformMeta, settings.usdToKes, settings.deductFees, settings.feePercent]
  );
  const totalUnpaidForecastUsd = cashflowForecast.reduce((sum, b) => sum + b.usd, 0);

  // Deduplicated monthly recurring expenses not yet logged for the current YYYY-MM
  const currentMonthKey = localDateKey().slice(0, 7);
  const dueRecurringBills = useMemo(() => {
    const recurringTemplates = new Map<string, ExpenseItem>();
    const loggedThisMonth = new Set<string>();

    for (const ex of expenses) {
      const key = `${ex.title.trim().toLowerCase()}|${ex.category}`;
      if (ex.date?.slice(0, 7) === currentMonthKey) {
        loggedThisMonth.add(key);
      }
      if (ex.recurring) {
        const existing = recurringTemplates.get(key);
        if (!existing || ex.date.localeCompare(existing.date) > 0) {
          recurringTemplates.set(key, ex);
        }
      }
    }

    const due: ExpenseItem[] = [];
    for (const [key, template] of recurringTemplates.entries()) {
      if (!loggedThisMonth.has(key)) {
        due.push(template);
      }
    }
    return due.sort((a, b) => b.amountKes - a.amountKes);
  }, [expenses, currentMonthKey]);

  const dueRecurringTotalKes = dueRecurringBills.reduce(
    (sum, ex) => sum + ex.amountKes,
    0
  );

  const handleLogRecurring = () => {
    if (dueRecurringBills.length === 0) return;
    const nowDate = new Date();
    const year = nowDate.getFullYear();
    const monthIndex = nowDate.getMonth();
    const maxDay = new Date(year, monthIndex + 1, 0).getDate();
    const nowIso = nowDate.toISOString();

    const newEntries: ExpenseItem[] = dueRecurringBills.map((tpl) => {
      const rawDay = parseInt(tpl.date.slice(8, 10), 10);
      const safeDay = Number.isFinite(rawDay)
        ? Math.min(maxDay, Math.max(1, rawDay))
        : Math.min(maxDay, nowDate.getDate());
      const dateStr = `${currentMonthKey}-${String(safeDay).padStart(2, '0')}`;
      return {
        id: makeId('exp'),
        title: tpl.title,
        category: tpl.category,
        amountKes: tpl.amountKes,
        date: dateStr,
        recurring: true,
        note: tpl.note || 'Auto-logged monthly bill',
        updatedAt: nowIso,
      };
    });

    if (onAddExpenses) {
      onAddExpenses(newEntries);
    } else {
      for (const item of newEntries) {
        onAddExpense(item);
      }
    }
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    const rate = Math.max(0, parseFloat(mRate) || 0);
    const mins = Math.max(1, parseFloat(mMinutes) || 1);
    const tasks = Math.max(1, parseInt(mTasks, 10) || 1);
    const activeSeconds = Math.round(mins * 60);
    const earnedUsd =
      mPayMode === 'hourly' ? (activeSeconds / 3600) * rate : rate * tasks;
    const endedAt = new Date();
    const startedAt = new Date(endedAt.getTime() - activeSeconds * 1000);
    const feeAtLog = getEffectiveFee(mPlatform);

    onAddManual({
      id: makeId('ses'),
      platform: mPlatform,
      taskType: mTaskType,
      payMode: mPayMode,
      rateUsd: rate,
      taskCount: tasks,
      activeSeconds,
      idleSeconds: 0,
      earnedUsd: Math.round(earnedUsd * 100) / 100,
      fxRateAtLog: settings.usdToKes,
      feePercentAtLog: feeAtLog,
      payoutStatus: mStatus,
      ...(mStatus === 'paid' ? { paidAt: endedAt.toISOString() } : {}),
      note: mNote.trim() || 'Manual entry',
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      updatedAt: endedAt.toISOString(),
    });
    setMNote('');
    setManualOpen(false);
  };

  const openNewExpense = () => {
    setEditingExpenseId(null);
    setExTitle('');
    setExCategory('Internet');
    setExAmount('');
    setExDate(localDateKey());
    setExRecurring(false);
    setExNote('');
    setExpenseOpen(true);
  };

  const openEditExpense = (item: ExpenseItem) => {
    setEditingExpenseId(item.id);
    setExTitle(item.title);
    setExCategory(item.category);
    setExAmount(String(item.amountKes));
    setExDate(item.date);
    setExRecurring(item.recurring);
    setExNote(item.note);
    setExpenseOpen(true);
  };

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.max(0, parseFloat(exAmount) || 0);
    if (!exTitle.trim() || amount <= 0) return;
    const nowIso = new Date().toISOString();
    if (editingExpenseId) {
      const prev = expenses.find((x) => x.id === editingExpenseId);
      if (prev) {
        onUpdateExpense({
          ...prev,
          title: exTitle.trim(),
          category: exCategory,
          amountKes: Math.round(amount * 100) / 100,
          date: exDate || localDateKey(),
          recurring: exRecurring,
          note: exNote.trim(),
          updatedAt: nowIso,
        });
      }
    } else {
      onAddExpense({
        id: makeId('exp'),
        title: exTitle.trim(),
        category: exCategory,
        amountKes: Math.round(amount * 100) / 100,
        date: exDate || localDateKey(),
        recurring: exRecurring,
        note: exNote.trim(),
        updatedAt: nowIso,
      });
    }
    setExpenseOpen(false);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#F8FAFC]">
            Earnings, Expenses & Payouts
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            {summary.count} {summary.count === 1 ? 'session' : 'sessions'} ·{' '}
            <span className="font-mono tabular-nums text-[#F8FAFC]">
              {formatUsd(summary.usd)}
            </span>{' '}
            · Net profit{' '}
            <span
              className={`font-mono tabular-nums font-medium ${
                trueNetProfitKes >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
              }`}
            >
              {formatKes(trueNetProfitKes)}
            </span>
            {settings.taxReservePercent > 0 && trueNetProfitKes > 0 && (
              <span>
                {' '}· Tax ({settings.taxReservePercent}%):{' '}
                <span className="font-mono tabular-nums text-[#F8FAFC]">
                  {formatKes(totalTaxReserveKes)}
                </span>
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenInsights && (
            <button
              type="button"
              onClick={onOpenInsights}
              className="btn-press inline-flex h-10 items-center gap-2 rounded-lg border border-[#00A859]/45 bg-[#00A859]/12 px-3.5 text-sm font-medium text-[#34D399] hover:bg-[#00A859]/22 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              AI Summary
            </button>
          )}
          {onOpenTaxStatement && (
            <button
              type="button"
              onClick={onOpenTaxStatement}
              className="btn-press inline-flex h-10 items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3.5 text-sm font-medium text-[#F8FAFC] hover:bg-white/[0.1] whitespace-nowrap shrink-0"
            >
              <ReceiptText className="h-4 w-4 text-[#CBD5E1]" aria-hidden="true" />
              Tax Statement
            </button>
          )}
          <button
            type="button"
            onClick={onOpenInvoice}
            className="btn-press inline-flex h-10 items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3.5 text-sm font-medium text-[#F8FAFC] hover:bg-white/[0.1] whitespace-nowrap shrink-0"
          >
            <FileText className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
            {invoiceCount > 0 ? `Invoices · ${invoiceCount}` : 'Invoices'}
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            disabled={sessions.length === 0}
            className="btn-press inline-flex h-10 items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3.5 text-sm font-medium text-[#F8FAFC] hover:bg-white/[0.1] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => setManualOpen((v) => !v)}
            className="btn-press inline-flex h-10 items-center gap-2 rounded-lg bg-[#00A859] px-4 text-sm font-semibold text-[#F8FAFC] hover:bg-[#10B981] shadow-[0_6px_20px_-8px_rgba(0,168,89,0.55)] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Manual Log
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: '7d', label: '7 days' },
              { id: '30d', label: '30 days' },
              { id: 'all', label: 'All time' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`btn-press rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                range === r.id
                  ? 'bg-white/[0.12] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by payout status"
            value={payoutFilter}
            onChange={(e) =>
              setPayoutFilter(e.target.value as 'all' | 'unpaid' | 'paid')
            }
            className="h-9 rounded-lg glass-inset px-3 text-xs text-[#F8FAFC]"
          >
            <option value="all">All payouts</option>
            <option value="unpaid">Unpaid / Processing</option>
            <option value="paid">Paid only</option>
          </select>

          <select
            aria-label="Filter by platform"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="h-9 rounded-lg glass-inset px-3 text-xs text-[#F8FAFC]"
          >
            <option value="All">All platforms</option>
            {usedPlatforms.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Profit Strip */}
      <div className="glass-panel rounded-xl grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
        <div className="p-3.5 sm:p-4 border-r border-b lg:border-b-0 border-white/[0.08]">
          <div className="text-[11px] text-[#94A3B8]">Net revenue</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[#F8FAFC] tabular-nums">
            {formatKes(totalNetKesFiltered)}
          </div>
          <div className="text-[11px] font-mono text-[#64748B] tabular-nums">
            {formatUsd(summary.usd)} gross
          </div>
        </div>
        <div className="p-3.5 sm:p-4 border-b lg:border-b-0 lg:border-r border-white/[0.08]">
          <div className="text-[11px] text-[#94A3B8]">Business expenses</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[#FB7185] tabular-nums">
            −{formatKes(totalExpensesKes)}
          </div>
          <div className="text-[11px] text-[#64748B]">
            {filteredExpenses.length} {filteredExpenses.length === 1 ? 'item' : 'items'}
          </div>
        </div>
        <div className="p-3.5 sm:p-4 border-r border-white/[0.08]">
          <div className="text-[11px] text-[#94A3B8]">True net profit</div>
          <div
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              trueNetProfitKes >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
            }`}
          >
            {formatKes(trueNetProfitKes)}
          </div>
          <div className="text-[11px] text-[#64748B]">
            After fees & costs
          </div>
        </div>
        <div className="p-3.5 sm:p-4">
          <div className="text-[11px] text-[#94A3B8]">Tax reserve ({settings.taxReservePercent}%)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[#CBD5E1] tabular-nums">
            {formatKes(totalTaxReserveKes)}
          </div>
          <div className="text-[11px] text-[#64748B]">
            On net profit
          </div>
        </div>
      </div>

      {/* Upcoming Payout Cashflow Forecast */}
      {totalUnpaidForecastUsd > 0 && (
        <section
          aria-label="Upcoming payout cashflow forecast"
          className="glass-panel rounded-xl overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 border-b border-white/[0.08]">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              Upcoming Payout Forecast
            </h2>
            <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
              Estimated from platform hold periods
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4">
            {cashflowForecast.map((bucket, idx) => (
              <div
                key={bucket.id}
                className={`p-3.5 sm:p-4 border-white/[0.08] ${
                  idx % 2 === 0 ? 'border-r' : ''
                } ${idx < 2 ? 'border-b lg:border-b-0' : ''} ${
                  idx === 1 ? 'lg:border-r' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className={
                      bucket.id === 'ready' && bucket.usd > 0
                        ? 'text-[#34D399] font-medium'
                        : 'text-[#94A3B8]'
                    }
                  >
                    {bucket.label}
                  </span>
                  <span className="font-mono text-[#64748B]">{bucket.rangeLabel}</span>
                </div>
                <div className="mt-1 font-mono text-base font-semibold text-[#F8FAFC] tabular-nums">
                  {formatUsd(bucket.usd)}
                </div>
                <div className="font-mono text-[11px] text-[#34D399]/90 tabular-nums">
                  {formatKes(bucket.netKes)}
                </div>
                <div className="mt-1 text-[11px] text-[#64748B] truncate">
                  {bucket.count === 0
                    ? 'No pending payouts'
                    : `${bucket.count} ${bucket.count === 1 ? 'log' : 'logs'} · ${bucket.platforms.join(', ')}`}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Best-Paying Platform & Task-Type ROI Ranking */}
      {(platformRoi.length > 0 || taskTypeRoi.length > 0) && (
        <section
          aria-label="ROI ranking by effective hourly rate"
          className="grid grid-cols-1 lg:grid-cols-2 gap-4"
        >
          <div className="glass-panel rounded-xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-[#F8FAFC]">
                Best-Paying Platforms (Net ROI)
              </h2>
              <span className="text-[11px] text-[#64748B]">USD/hr after fee</span>
            </div>
            <div className="space-y-2.5">
              {platformRoi.map((row, idx) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <div className="min-w-0 truncate">
                      <span className="font-mono text-[#64748B] mr-1.5">#{idx + 1}</span>
                      <span className="font-medium text-[#F8FAFC]">{row.label}</span>
                      <span className="text-[#64748B] ml-2 text-[11px]">{row.meta}</span>
                    </div>
                    <span className="font-mono text-[#34D399] tabular-nums shrink-0">
                      {formatUsd(row.netHourlyUsd)}/h
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className={`h-full rounded-full origin-left ${
                        idx === 0 ? 'bg-[#34D399]' : 'bg-[#00A859]/65'
                      }`}
                      style={{ transform: `scaleX(${Math.min(1, row.netHourlyUsd / maxRoi)})` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-[#F8FAFC]">
                Best-Paying Task Types
              </h2>
              <span className="text-[11px] text-[#64748B]">KES/hr net</span>
            </div>
            <div className="space-y-2.5">
              {taskTypeRoi.map((row, idx) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <div className="min-w-0 truncate">
                      <span className="font-mono text-[#64748B] mr-1.5">#{idx + 1}</span>
                      <span className="font-medium text-[#F8FAFC]">{row.label}</span>
                      <span className="text-[#64748B] ml-2 text-[11px]">{row.meta}</span>
                    </div>
                    <span className="font-mono text-[#CBD5E1] tabular-nums shrink-0">
                      {formatKes(row.netHourlyKes)}/h
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className={`h-full rounded-full origin-left ${
                        idx === 0 ? 'bg-[#F8FAFC]/80' : 'bg-white/30'
                      }`}
                      style={{ transform: `scaleX(${Math.min(1, row.netHourlyUsd / maxRoi)})` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Platform-by-Platform Earnings & Hold Summary */}
      {platformBreakdown.length > 0 && (
        <section
          aria-label="Platform earnings and payout breakdown"
          className="glass-panel rounded-xl overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 border-b border-white/[0.08]">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              Platform Breakdown & Payout Schedules
            </h2>
            <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
              Uses each platform&apos;s fee % & hold period
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] text-[#64748B]">
                  <th className="py-2.5 pl-4 pr-3 sm:pl-5">Platform</th>
                  <th className="py-2.5 px-3 text-right">Fee / Hold</th>
                  <th className="py-2.5 px-3 text-right">Hours</th>
                  <th className="py-2.5 px-3 text-right">Unpaid</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Net Total</th>
                  <th className="py-2.5 pl-2 pr-4 sm:pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {platformBreakdown.map((row) => (
                  <tr key={row.platform} className="hover:bg-white/[0.03]">
                    <td className="py-2.5 pl-4 pr-3 sm:pl-5 font-medium text-[#F8FAFC] whitespace-nowrap">
                      {row.platform}{' '}
                      <span className="font-normal text-[#64748B]">({row.count})</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#94A3B8] tabular-nums whitespace-nowrap">
                      {row.feePct}%{typeof row.holdDays === 'number' ? ` · ${row.holdDays}d` : ''}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#CBD5E1] tabular-nums whitespace-nowrap">
                      {formatDurationCompact(row.activeSeconds)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#F59E0B] tabular-nums whitespace-nowrap">
                      {row.unpaidUsd > 0 ? formatUsd(row.unpaidUsd) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#34D399] tabular-nums whitespace-nowrap">
                      {row.paidUsd > 0 ? formatUsd(row.paidUsd) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-[#F8FAFC] tabular-nums whitespace-nowrap">
                      {formatUsd(row.netUsd)}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 sm:pr-5 text-right whitespace-nowrap">
                      {row.unpaidUsd > 0 ? (
                        <button
                          type="button"
                          onClick={() => onMarkPlatformPaid(row.platform)}
                          className="btn-press inline-flex items-center gap-1 rounded border border-[#00A859]/45 bg-[#00A859]/12 px-2 py-1 text-[11px] font-medium text-[#34D399] hover:bg-[#00A859]/22"
                        >
                          <CheckCheck className="h-3 w-3" />
                          Mark Paid
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#64748B]">Settled</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Business Expenses (KES) Section */}
      <section aria-label="Business expenses tracker" className="glass-panel rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 border-b border-white/[0.08]">
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              Business Expenses (KES)
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Internet, power, software, and gear deducted from revenue for true profit.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportExpensesCsv}
              disabled={expenses.length === 0}
              className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.04] px-2.5 text-xs text-[#CBD5E1] hover:text-[#F8FAFC] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={openNewExpense}
              className="btn-press inline-flex h-8 items-center gap-1 rounded-md border border-[#C81E32]/45 bg-[#C81E32]/15 px-2.5 text-xs font-medium text-[#FCA5A5] hover:bg-[#C81E32]/25"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Expense
            </button>
          </div>
        </div>

        {dueRecurringBills.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#00A859]/[0.07] px-4 py-3 sm:px-5">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Repeat className="h-4 w-4 text-[#34D399] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#F8FAFC]">
                  {dueRecurringBills.length}{' '}
                  {dueRecurringBills.length === 1 ? 'recurring bill' : 'recurring bills'} due for{' '}
                  <span className="font-mono">{currentMonthKey}</span>
                  <span className="text-[#64748B]"> · </span>
                  <span className="font-mono text-[#34D399] tabular-nums">
                    {formatKes(dueRecurringTotalKes)}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#94A3B8] truncate">
                  {dueRecurringBills.map((b) => b.title).join(', ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogRecurring}
              className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#00A859]/50 bg-[#00A859]/20 px-3 text-xs font-semibold text-[#34D399] hover:bg-[#00A859]/30 whitespace-nowrap shrink-0"
            >
              <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              Log Recurring ({dueRecurringBills.length})
            </button>
          </div>
        )}

        {expenseOpen && (
          <form
            onSubmit={handleSaveExpense}
            className="border-b border-white/[0.08] bg-white/[0.02] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Description</span>
                <input
                  type="text"
                  required
                  value={exTitle}
                  onChange={(e) => setExTitle(e.target.value)}
                  placeholder="e.g. Safaricom Fibre"
                  className="h-9 rounded-lg glass-inset px-3 text-xs text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Category</span>
                <select
                  value={exCategory}
                  onChange={(e) => setExCategory(e.target.value as ExpenseCategory)}
                  className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Amount (KES)</span>
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={exAmount}
                  onChange={(e) => setExAmount(e.target.value)}
                  placeholder="2999"
                  className="h-9 rounded-lg glass-inset px-3 font-mono text-xs text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Date</span>
                <input
                  type="date"
                  value={exDate}
                  onChange={(e) => setExDate(e.target.value)}
                  className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[200px]">
                <input
                  type="text"
                  value={exNote}
                  onChange={(e) => setExNote(e.target.value)}
                  placeholder="Optional note"
                  className="h-9 flex-1 min-w-[160px] rounded-lg glass-inset px-3 text-xs text-[#F8FAFC]"
                />
                <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exRecurring}
                    onChange={(e) => setExRecurring(e.target.checked)}
                    className="rounded border-white/20 bg-black/40 text-[#00A859]"
                  />
                  Monthly recurring
                </label>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExpenseOpen(false)}
                  className="h-8 px-3 text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-press h-8 rounded-md bg-[#00A859] px-3.5 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981]"
                >
                  {editingExpenseId ? 'Save' : 'Add'}
                </button>
              </div>
            </div>
          </form>
        )}

        {filteredExpenses.length === 0 ? (
          <div className="px-5 py-5 text-xs text-[#64748B]">
            No expenses logged for this period.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {filteredExpenses.map((ex) => (
              <div
                key={ex.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5 hover:bg-white/[0.03]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs">
                    <span className="font-medium text-[#F8FAFC]">{ex.title}</span>
                    <span className="text-[#475569]">·</span>
                    <span className="text-[#94A3B8]">{ex.category}</span>
                    {ex.recurring && (
                      <>
                        <span className="text-[#475569]">·</span>
                        <span className="text-[#34D399]">Monthly</span>
                      </>
                    )}
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    {ex.date}
                    {ex.note ? ` — ${ex.note}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-medium text-[#FB7185] tabular-nums">
                    −{formatKes(ex.amountKes)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditExpense(ex)}
                    aria-label={`Edit expense ${ex.title}`}
                    className="p-1 rounded text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.08]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteExpense(ex.id)}
                    aria-label={`Delete expense ${ex.title}`}
                    className="p-1 rounded text-[#64748B] hover:text-[#FB7185] hover:bg-[#C81E32]/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Manual Entry Form */}
      {manualOpen && (
        <form
          onSubmit={handleAddManual}
          className="glass-panel-strong rounded-xl p-4 sm:p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              Add Manual Session Entry
            </h2>
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="p-1 text-[#64748B] hover:text-[#F8FAFC]"
              aria-label="Close manual entry"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Platform</span>
              <input
                type="text"
                required
                list="gighub-platforms"
                value={mPlatform}
                onChange={(e) => setMPlatform(e.target.value)}
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F8FAFC]"
              />
              <datalist id="gighub-platforms">
                {platformChoices.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Task type</span>
              <select
                value={mTaskType}
                onChange={(e) => setMTaskType(e.target.value as TaskType)}
                className="h-10 rounded-lg glass-inset px-2.5 text-sm text-[#F8FAFC]"
              >
                {TASK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Pay mode</span>
              <select
                value={mPayMode}
                onChange={(e) => setMPayMode(e.target.value as PayMode)}
                className="h-10 rounded-lg glass-inset px-2.5 text-sm text-[#F8FAFC]"
              >
                <option value="hourly">Hourly</option>
                <option value="per-task">Per task</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>{mPayMode === 'hourly' ? 'USD / hr' : 'USD / task'}</span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={mRate}
                onChange={(e) => setMRate(e.target.value)}
                className="h-10 rounded-lg glass-inset px-3 font-mono text-sm text-[#F8FAFC]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Minutes</span>
              <input
                type="number"
                min="1"
                step="1"
                value={mMinutes}
                onChange={(e) => setMMinutes(e.target.value)}
                className="h-10 rounded-lg glass-inset px-3 font-mono text-sm text-[#F8FAFC]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Payout</span>
              <select
                value={mStatus}
                onChange={(e) => setMStatus(e.target.value as PayoutStatus)}
                className="h-10 rounded-lg glass-inset px-2.5 text-sm text-[#F8FAFC]"
              >
                {PAYOUT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {PAYOUT_STATUS_LABEL[st]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {mPayMode === 'per-task' && (
              <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>Tasks count</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={mTasks}
                  onChange={(e) => setMTasks(e.target.value)}
                  className="h-10 rounded-lg glass-inset px-3 font-mono text-sm text-[#F8FAFC]"
                />
              </label>
            )}
            <label className="sm:col-span-2 flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Note</span>
              <input
                type="text"
                value={mNote}
                onChange={(e) => setMNote(e.target.value)}
                placeholder="Optional description of work completed"
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F8FAFC]"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="h-9 rounded-lg px-3.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-press h-9 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981]"
            >
              Save Entry
            </button>
          </div>
        </form>
      )}

      {/* Responsive Ledger Table */}
      <section className="glass-panel rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#94A3B8]">
            No logged sessions match this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-[#64748B]">
                  <th className="py-3 pl-4 pr-3 sm:pl-5">Date</th>
                  <th className="py-3 px-3">Platform / Task</th>
                  <th className="py-3 px-3">Payout</th>
                  <th className="py-3 px-3 text-right">Duration</th>
                  <th className="py-3 px-3 text-right">USD</th>
                  <th className="py-3 px-3 text-right">
                    {settings.deductFees ? 'Net KES' : 'Gross KES'}
                  </th>
                  <th className="py-3 pl-2 pr-4 sm:pr-5 w-20 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {filtered.map((s) => {
                  const pMeta = platformMeta.get(s.platform.toLowerCase());
                  const feePct = getEffectiveFee(s.platform, s.feePercentAtLog);
                  const expectedDate =
                    s.payoutStatus !== 'paid'
                      ? computeExpectedPayoutDate(s.endedAt, pMeta?.holdDays)
                      : '';
                  const kes = usdToKes(
                    s.earnedUsd,
                    settings.usdToKes,
                    settings.deductFees,
                    feePct
                  );
                  return (
                    <tr
                      key={s.id}
                      className="hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3 pl-4 pr-3 sm:pl-5 text-xs text-[#94A3B8] whitespace-nowrap">
                        {formatShortDate(s.endedAt)}
                      </td>
                      <td className="py-3 px-3 min-w-[170px]">
                        <div className="font-medium text-[#F8FAFC]">
                          {s.platform}{' '}
                          <span className="font-normal text-xs text-[#64748B]">
                            · {s.taskType}
                          </span>
                        </div>
                        {s.note && (
                          <div className="text-xs text-[#64748B] truncate max-w-xs">
                            {s.note}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          <select
                            aria-label={`Payout status for ${s.platform}`}
                            value={s.payoutStatus}
                            onChange={(e) =>
                              onUpdatePayoutStatus(
                                s.id,
                                e.target.value as PayoutStatus
                              )
                            }
                            className={`h-7 rounded glass-inset px-1.5 text-xs font-medium w-fit ${PAYOUT_TEXT[s.payoutStatus]}`}
                          >
                            {PAYOUT_STATUSES.map((st) => (
                              <option key={st} value={st} className="text-[#F8FAFC]">
                                {PAYOUT_STATUS_LABEL[st]}
                              </option>
                            ))}
                          </select>
                          {expectedDate && (
                            <span className="text-[10px] font-mono text-[#64748B]">
                              Est. {expectedDate}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-[#CBD5E1] tabular-nums whitespace-nowrap">
                        {formatDurationCompact(s.activeSeconds)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs font-medium text-[#F8FAFC] tabular-nums whitespace-nowrap">
                        {formatUsd(s.earnedUsd)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-[#34D399] tabular-nums whitespace-nowrap">
                        {formatKes(kes)}
                      </td>
                      <td className="py-3 pl-2 pr-4 sm:pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEdit(s)}
                            aria-label={`Edit ${s.platform} log`}
                            className="p-1 rounded text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.08]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(s.id)}
                            aria-label={`Delete ${s.platform} log`}
                            className="p-1 rounded text-[#64748B] hover:text-[#FB7185] hover:bg-[#C81E32]/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

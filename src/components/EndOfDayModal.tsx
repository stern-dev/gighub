import { useMemo } from 'react';
import { Copy, X } from 'lucide-react';
import type { AppSettings, ChecklistItem, ExpenseItem, SessionLog } from '../types';
import {
  formatDurationCompact,
  formatKes,
  formatUsd,
  isSameDay,
  localDateKey,
  usdToKes,
} from '../utils/format';
import { copyToClipboard } from '../utils/storage';

interface EndOfDayModalProps {
  open: boolean;
  onClose: () => void;
  sessions: SessionLog[];
  expenses: ExpenseItem[];
  checklist: ChecklistItem[];
  settings: AppSettings;
  onToast: (msg: string, tone?: 'success' | 'info' | 'warning') => void;
}

export function EndOfDayModal({
  open,
  onClose,
  sessions,
  expenses,
  checklist,
  settings,
  onToast,
}: EndOfDayModalProps) {
  const summary = useMemo(() => {
    const now = new Date();
    const todayKey = localDateKey(now);
    const todaySessions = sessions.filter((s) => isSameDay(new Date(s.endedAt), now));
    const todayExpenses = expenses.filter((e) => e.date === todayKey);
    const visibleChecklist = checklist.filter((c) => c.dateKey === todayKey || !c.done);

    let totalUsd = 0;
    let totalSecs = 0;
    let totalTasks = 0;
    const byPlatform = new Map<string, { usd: number; secs: number }>();

    for (const s of todaySessions) {
      totalUsd += s.earnedUsd;
      totalSecs += s.activeSeconds;
      totalTasks += s.taskCount;
      const curr = byPlatform.get(s.platform) ?? { usd: 0, secs: 0 };
      curr.usd += s.earnedUsd;
      curr.secs += s.activeSeconds;
      byPlatform.set(s.platform, curr);
    }

    let topPlatform = '—';
    let topRate = 0;
    for (const [name, v] of byPlatform.entries()) {
      const rate = v.secs > 0 ? v.usd / (v.secs / 3600) : 0;
      if (rate > topRate) {
        topRate = rate;
        topPlatform = `${name} (${formatUsd(rate)}/h)`;
      }
    }

    const netKes = usdToKes(
      totalUsd,
      settings.usdToKes,
      settings.deductFees,
      settings.feePercent
    );
    const expKes = todayExpenses.reduce((sum, e) => sum + e.amountKes, 0);
    const profitKes = netKes - expKes;
    const goalPct =
      settings.dailyGoalUsd > 0 ? Math.round((totalUsd / settings.dailyGoalUsd) * 100) : 0;
    const doneChecks = visibleChecklist.filter((c) => c.done).length;

    return {
      todayKey,
      count: todaySessions.length,
      totalUsd,
      totalSecs,
      totalTasks,
      effRate: totalSecs > 0 ? totalUsd / (totalSecs / 3600) : 0,
      netKes,
      expKes,
      profitKes,
      goalPct,
      topPlatform,
      doneChecks,
      totalChecks: visibleChecklist.length,
      completedItems: visibleChecklist.filter((c) => c.done).map((c) => c.text),
      openItems: visibleChecklist.filter((c) => !c.done).map((c) => c.text),
    };
  }, [sessions, expenses, checklist, settings]);

  if (!open) return null;

  const markdownWrap = [
    `## GigHub Daily Wrap — ${summary.todayKey}`,
    `- Focus time: ${formatDurationCompact(summary.totalSecs)} (${summary.count} sessions, ${summary.totalTasks} tasks)`,
    `- Earnings: ${formatUsd(summary.totalUsd)} (${formatKes(summary.netKes)} net) · ${summary.goalPct}% of daily goal`,
    summary.expKes > 0
      ? `- Expenses: -${formatKes(summary.expKes)} · True net profit: ${formatKes(summary.profitKes)}`
      : null,
    summary.effRate > 0 ? `- Avg effective rate: ${formatUsd(summary.effRate)}/hr` : null,
    summary.topPlatform !== '—' ? `- Best platform today: ${summary.topPlatform}` : null,
    `- Checklist: ${summary.doneChecks}/${summary.totalChecks} completed`,
    summary.completedItems.length > 0
      ? `\nCompleted:\n${summary.completedItems.map((t) => `- [x] ${t}`).join('\n')}`
      : null,
    summary.openItems.length > 0
      ? `\nCarry-over:\n${summary.openItems.map((t) => `- [ ] ${t}`).join('\n')}`
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = async () => {
    const ok = await copyToClipboard(markdownWrap);
    onToast(ok ? 'Copied End-of-Day summary' : 'Could not copy summary', ok ? 'success' : 'warning');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eod-wrap-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong modal-enter relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl">
        <div className="kenya-hairline sticky top-0 z-10 h-[2px] w-full" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2 id="eod-wrap-title" className="text-base font-semibold text-[#F8FAFC]">
              End-of-Day Wrap
            </h2>
            <p className="text-xs font-mono text-[#64748B]">{summary.todayKey}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wrap summary"
            className="p-1 rounded-md text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="glass-inset rounded-lg p-3">
              <div className="text-[11px] text-[#94A3B8]">Earned today</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#34D399] tabular-nums">
                {formatUsd(summary.totalUsd)}
              </div>
              <div className="font-mono text-[11px] text-[#64748B] tabular-nums">
                {formatKes(summary.profitKes)} {summary.expKes > 0 ? 'profit' : 'net'}
              </div>
            </div>
            <div className="glass-inset rounded-lg p-3">
              <div className="text-[11px] text-[#94A3B8]">Focus time</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#F8FAFC] tabular-nums">
                {formatDurationCompact(summary.totalSecs)}
              </div>
              <div className="font-mono text-[11px] text-[#64748B] tabular-nums">
                {summary.count} {summary.count === 1 ? 'log' : 'logs'} · {summary.goalPct}% goal
              </div>
            </div>
          </div>

          <div className="glass-inset rounded-lg p-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#94A3B8]">Best platform</span>
              <span className="font-mono text-[#F8FAFC]">{summary.topPlatform}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#94A3B8]">Shift checklist</span>
              <span className="font-mono text-[#34D399]">
                {summary.doneChecks} / {summary.totalChecks} done
              </span>
            </div>
            {summary.expKes > 0 && (
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Expenses logged today</span>
                <span className="font-mono text-[#FB7185]">−{formatKes(summary.expKes)}</span>
              </div>
            )}
          </div>

          <pre className="whitespace-pre-wrap break-words rounded-lg border border-white/[0.07] bg-black/45 p-3 font-mono text-[11px] leading-relaxed text-[#CBD5E1] max-h-44 overflow-y-auto">
            {markdownWrap}
          </pre>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg px-3.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981]"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Markdown Summary
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

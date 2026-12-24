import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Printer,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  ExpenseCategory,
  ExpenseItem,
  PlatformItem,
  SessionLog,
} from '../types';
import {
  formatDurationCompact,
  formatKes,
  formatUsd,
  localDateKey,
} from '../utils/format';
import { copyToClipboard } from '../utils/storage';

interface TaxStatementModalProps {
  open: boolean;
  onClose: () => void;
  sessions: SessionLog[];
  expenses: ExpenseItem[];
  platforms: PlatformItem[];
  settings: AppSettings;
  onToast: (text: string, tone?: 'success' | 'warning' | 'info') => void;
}

function getMonthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || 1;
  const d = new Date(y, m - 1 + delta, 1, 12, 0, 0);
  return getMonthKey(d);
}

function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), (Number(mStr) || 1) - 1, 1, 12, 0, 0);
  if (Number.isNaN(d.getTime())) return monthKey;
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function sessionMonthKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return getMonthKey(d);
}

export function TaxStatementModal({
  open,
  onClose,
  sessions,
  expenses,
  platforms,
  settings,
  onToast,
}: TaxStatementModalProps) {
  const currentMonthKey = getMonthKey(new Date());
  const [monthKey, setMonthKey] = useState(currentMonthKey);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setCopied(false);
    }
  }, [open]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonthKey, monthKey]);
    for (const s of sessions) {
      const k = sessionMonthKey(s.endedAt);
      if (k) set.add(k);
    }
    for (const ex of expenses) {
      const k = ex.date?.slice(0, 7);
      if (k && /^\d{4}-\d{2}$/.test(k)) set.add(k);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [sessions, expenses, currentMonthKey, monthKey]);

  const platformFeeMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of platforms) {
      if (typeof p.feePercent === 'number') {
        map.set(p.name.toLowerCase(), p.feePercent);
      }
    }
    return map;
  }, [platforms]);

  const report = useMemo(() => {
    const monthSessions = sessions
      .filter((s) => sessionMonthKey(s.endedAt) === monthKey)
      .sort((a, b) => a.endedAt.localeCompare(b.endedAt));

    const monthExpenses = expenses
      .filter((ex) => ex.date?.slice(0, 7) === monthKey)
      .sort((a, b) => a.date.localeCompare(b.date));

    const platformRowsMap = new Map<
      string,
      {
        platform: string;
        sessions: number;
        activeSeconds: number;
        grossUsd: number;
        feeUsd: number;
        netUsd: number;
        netKes: number;
      }
    >();

    let grossUsd = 0;
    let totalFeesUsd = 0;
    let netUsd = 0;
    let grossKes = 0;
    let totalFeesKes = 0;
    let netRevenueKes = 0;
    let totalSeconds = 0;
    let paidUsd = 0;
    let unpaidUsd = 0;

    for (const s of monthSessions) {
      const pFee = platformFeeMap.get(s.platform.toLowerCase());
      const feePct =
        typeof pFee === 'number'
          ? pFee
          : typeof s.feePercentAtLog === 'number'
          ? s.feePercentAtLog
          : settings.feePercent;
      const fx = s.fxRateAtLog > 0 ? s.fxRateAtLog : settings.usdToKes;
      const feeUsd = settings.deductFees ? s.earnedUsd * (feePct / 100) : 0;
      const sNetUsd = s.earnedUsd - feeUsd;
      const sGrossKes = s.earnedUsd * fx;
      const sFeeKes = feeUsd * fx;
      const sNetKes = sNetUsd * fx;

      grossUsd += s.earnedUsd;
      totalFeesUsd += feeUsd;
      netUsd += sNetUsd;
      grossKes += sGrossKes;
      totalFeesKes += sFeeKes;
      netRevenueKes += sNetKes;
      totalSeconds += s.activeSeconds;
      if (s.payoutStatus === 'paid') paidUsd += s.earnedUsd;
      else unpaidUsd += s.earnedUsd;

      const row = platformRowsMap.get(s.platform) ?? {
        platform: s.platform,
        sessions: 0,
        activeSeconds: 0,
        grossUsd: 0,
        feeUsd: 0,
        netUsd: 0,
        netKes: 0,
      };
      row.sessions += 1;
      row.activeSeconds += s.activeSeconds;
      row.grossUsd += s.earnedUsd;
      row.feeUsd += feeUsd;
      row.netUsd += sNetUsd;
      row.netKes += sNetKes;
      platformRowsMap.set(s.platform, row);
    }

    const platformRows = Array.from(platformRowsMap.values()).sort(
      (a, b) => b.netKes - a.netKes
    );

    const categoryMap = new Map<ExpenseCategory, { count: number; totalKes: number }>();
    let totalExpensesKes = 0;
    for (const ex of monthExpenses) {
      totalExpensesKes += ex.amountKes;
      const curr = categoryMap.get(ex.category) ?? { count: 0, totalKes: 0 };
      curr.count += 1;
      curr.totalKes += ex.amountKes;
      categoryMap.set(ex.category, curr);
    }

    const categoryRows = Array.from(categoryMap.entries())
      .map(([category, v]) => ({ category, ...v }))
      .sort((a, b) => b.totalKes - a.totalKes);

    const trueNetProfitKes = netRevenueKes - totalExpensesKes;
    const taxReservePercent = settings.taxReservePercent;
    const taxReserveKes =
      taxReservePercent > 0 ? Math.max(0, trueNetProfitKes) * (taxReservePercent / 100) : 0;
    const takeHomeAfterTaxKes = trueNetProfitKes - taxReserveKes;
    const avgFx = grossUsd > 0 ? grossKes / grossUsd : settings.usdToKes;

    return {
      monthSessions,
      monthExpenses,
      platformRows,
      categoryRows,
      grossUsd,
      totalFeesUsd,
      netUsd,
      grossKes,
      totalFeesKes,
      netRevenueKes,
      totalExpensesKes,
      trueNetProfitKes,
      taxReservePercent,
      taxReserveKes,
      takeHomeAfterTaxKes,
      totalSeconds,
      paidUsd,
      unpaidUsd,
      avgFx,
    };
  }, [sessions, expenses, monthKey, platformFeeMap, settings]);

  if (!open) return null;

  const monthLabel = formatMonthLabel(monthKey);
  const generatedDate = localDateKey();
  const hasActivity = report.monthSessions.length > 0 || report.monthExpenses.length > 0;

  const handleCopyMarkdown = async () => {
    const lines: string[] = [
      `# Monthly P&L & Tax Reserve Statement — ${monthLabel}`,
      settings.invoiceSenderName ? `Contractor: ${settings.invoiceSenderName}` : '',
      settings.invoiceSenderEmail ? `Email: ${settings.invoiceSenderEmail}` : '',
      `Generated: ${generatedDate} · Avg FX: 1 USD = ${report.avgFx.toFixed(2)} KES`,
      '',
      '## Summary (KES Primary)',
      `- Gross revenue: ${formatKes(report.grossKes)} (${formatUsd(report.grossUsd)})`,
      settings.deductFees
        ? `- Platform / FX fees: -${formatKes(report.totalFeesKes)} (-${formatUsd(report.totalFeesUsd)})`
        : '',
      `- Net revenue: ${formatKes(report.netRevenueKes)} (${formatUsd(report.netUsd)})`,
      `- Business expenses: -${formatKes(report.totalExpensesKes)} (${report.monthExpenses.length} item${report.monthExpenses.length === 1 ? '' : 's'})`,
      `- **True net profit: ${formatKes(report.trueNetProfitKes)}**`,
      `- Tax reserve (${report.taxReservePercent}%): ${formatKes(report.taxReserveKes)}`,
      `- **Estimated take-home after tax: ${formatKes(report.takeHomeAfterTaxKes)}**`,
      '',
      `Active hours: ${formatDurationCompact(report.totalSeconds)} · Paid: ${formatUsd(report.paidUsd)} · Unpaid: ${formatUsd(report.unpaidUsd)}`,
    ].filter((l) => l !== '');

    if (report.platformRows.length > 0) {
      lines.push('', '## Revenue by Platform');
      for (const p of report.platformRows) {
        lines.push(
          `- ${p.platform} (${p.sessions} logs, ${formatDurationCompact(p.activeSeconds)}): ${formatKes(p.netKes)} net (${formatUsd(p.grossUsd)} gross${settings.deductFees ? `, -${formatUsd(p.feeUsd)} fees` : ''})`
        );
      }
    }

    if (report.categoryRows.length > 0) {
      lines.push('', '## Expenses by Category');
      for (const c of report.categoryRows) {
        lines.push(`- ${c.category} (${c.count}): -${formatKes(c.totalKes)}`);
      }
    }

    const ok = await copyToClipboard(lines.join('\n'));
    if (ok) {
      setCopied(true);
      onToast(`Copied ${monthLabel} P&L summary`, 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      onToast('Copy failed — use Print / Save PDF instead', 'warning');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px] print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tax-statement-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong modal-enter relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-xl print:max-w-none print:max-h-none print:border-0 print:shadow-none print:bg-white">
        <div
          className="kenya-hairline sticky top-0 z-10 h-[2px] w-full print:hidden"
          aria-hidden="true"
        />

        {/* Modal Header (hidden when printing) */}
        <div className="print:hidden border-b border-white/[0.08] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="tax-statement-title" className="text-base font-semibold text-[#F8FAFC]">
              Monthly P&L &amp; Tax Statement
            </h2>
            <div className="inline-flex items-center rounded-lg border border-white/[0.1] bg-black/35">
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                aria-label="Previous month"
                className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                aria-label="Select statement month"
                value={monthKey}
                onChange={(e) => setMonthKey(e.target.value)}
                className="bg-transparent px-2 py-1 font-mono text-xs text-[#F8FAFC] focus:outline-none"
              >
                {availableMonths.map((mk) => (
                  <option key={mk} value={mk}>
                    {formatMonthLabel(mk)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                disabled={monthKey >= currentMonthKey}
                aria-label="Next month"
                className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close tax statement"
            className="p-1.5 rounded-md text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.08]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Printable Statement Body */}
        <div className="p-5 sm:p-6 print:p-0">
          <div className="rounded-xl bg-[#F8FAFC] text-[#0F172A] p-6 sm:p-8 shadow-sm print:rounded-none print:shadow-none print:p-4">
            {/* Document Masthead */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#008751]" />
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                    GigHub Statement · KES Primary
                  </span>
                </div>
                <h3 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F172A]">
                  {monthLabel} P&amp;L &amp; Tax Reserve
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Generated {generatedDate} · Effective avg rate{' '}
                  <span className="font-mono font-medium text-slate-700 tabular-nums">
                    1 USD = {report.avgFx.toFixed(2)} KES
                  </span>
                </p>
              </div>
              <div className="text-left sm:text-right text-xs text-slate-600">
                <div className="font-semibold text-[#0F172A]">
                  {settings.invoiceSenderName || 'Independent Contractor'}
                </div>
                {settings.invoiceSenderEmail && <div>{settings.invoiceSenderEmail}</div>}
                <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                  {report.monthSessions.length} sessions ·{' '}
                  {formatDurationCompact(report.totalSeconds)}
                </div>
              </div>
            </div>

            {!hasActivity ? (
              <div className="my-8 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
                No logged sessions or expenses found for {monthLabel}. Select another month above.
              </div>
            ) : (
              <>
                {/* Executive Summary KPI Row (KES primary, USD breakdown) */}
                <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="text-[11px] font-medium text-slate-500">
                      Net Revenue (KES)
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                      {formatKes(report.netRevenueKes)}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                      {formatUsd(report.netUsd)} net
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="text-[11px] font-medium text-slate-500">
                      Business Expenses
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold text-[#B91C1C] tabular-nums">
                      −{formatKes(report.totalExpensesKes)}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                      {report.monthExpenses.length}{' '}
                      {report.monthExpenses.length === 1 ? 'entry' : 'entries'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5">
                    <div className="text-[11px] font-medium text-emerald-800">
                      True Net Profit
                    </div>
                    <div
                      className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                        report.trueNetProfitKes >= 0 ? 'text-[#008751]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {formatKes(report.trueNetProfitKes)}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-emerald-900/70 tabular-nums">
                      Taxable base
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-100/80 p-3.5">
                    <div className="text-[11px] font-medium text-slate-600">
                      Tax Reserve ({report.taxReservePercent}%)
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                      {formatKes(report.taxReserveKes)}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                      Take-home {formatKes(report.takeHomeAfterTaxKes)}
                    </div>
                  </div>
                </div>

                {/* Profit & Loss Waterfall */}
                <div className="mt-6">
                  <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 pb-2 border-b border-slate-200">
                    Profit &amp; Loss Statement
                  </h4>
                  <table className="w-full text-xs border-collapse mt-1">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-200">
                        <th className="py-2 pr-3 text-left font-medium">Line Item</th>
                        <th className="py-2 px-2 text-right font-medium">USD</th>
                        <th className="py-2 pl-2 text-right font-medium">KES</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-800">
                          Gross freelance revenue ({report.monthSessions.length} sessions)
                        </td>
                        <td className="py-2 px-2 text-right text-slate-600">
                          {formatUsd(report.grossUsd)}
                        </td>
                        <td className="py-2 pl-2 text-right font-medium text-[#0F172A]">
                          {formatKes(report.grossKes)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-600">
                          Less: Platform &amp; FX withdrawal fees
                          {!settings.deductFees ? ' (deduction off in settings)' : ''}
                        </td>
                        <td className="py-2 px-2 text-right text-slate-500">
                          {report.totalFeesUsd > 0 ? `−${formatUsd(report.totalFeesUsd)}` : '—'}
                        </td>
                        <td className="py-2 pl-2 text-right text-slate-600">
                          {report.totalFeesKes > 0 ? `−${formatKes(report.totalFeesKes)}` : '—'}
                        </td>
                      </tr>
                      <tr className="bg-slate-50/90">
                        <td className="py-2 pr-3 font-sans font-semibold text-[#0F172A]">
                          Net revenue after fees
                        </td>
                        <td className="py-2 px-2 text-right font-semibold text-slate-700">
                          {formatUsd(report.netUsd)}
                        </td>
                        <td className="py-2 pl-2 text-right font-semibold text-[#0F172A]">
                          {formatKes(report.netRevenueKes)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-600">
                          Less: Deductible business expenses ({report.monthExpenses.length} items)
                        </td>
                        <td className="py-2 px-2 text-right text-slate-500">
                          {report.totalExpensesKes > 0
                            ? `−${formatUsd(report.totalExpensesKes / Math.max(0.01, report.avgFx))}`
                            : '—'}
                        </td>
                        <td className="py-2 pl-2 text-right text-[#B91C1C]">
                          {report.totalExpensesKes > 0
                            ? `−${formatKes(report.totalExpensesKes)}`
                            : '—'}
                        </td>
                      </tr>
                      <tr className="border-t-2 border-slate-300 bg-emerald-50/60">
                        <td className="py-2.5 pr-3 font-sans font-bold text-[#0F172A]">
                          True net profit (before tax)
                        </td>
                        <td className="py-2.5 px-2 text-right font-semibold text-slate-700">
                          {formatUsd(
                            report.trueNetProfitKes / Math.max(0.01, report.avgFx)
                          )}
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right text-sm font-bold ${
                            report.trueNetProfitKes >= 0 ? 'text-[#008751]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {formatKes(report.trueNetProfitKes)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-slate-700">
                          Recommended tax reserve ({report.taxReservePercent}% of net profit)
                        </td>
                        <td className="py-2 px-2 text-right text-slate-500">
                          {formatUsd(report.taxReserveKes / Math.max(0.01, report.avgFx))}
                        </td>
                        <td className="py-2 pl-2 text-right font-semibold text-[#0F172A]">
                          {formatKes(report.taxReserveKes)}
                        </td>
                      </tr>
                      <tr className="bg-slate-100/80">
                        <td className="py-2.5 pr-3 font-sans font-bold text-[#0F172A]">
                          Estimated take-home after tax reserve
                        </td>
                        <td className="py-2.5 px-2 text-right font-semibold text-slate-700">
                          {formatUsd(
                            report.takeHomeAfterTaxKes / Math.max(0.01, report.avgFx)
                          )}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-bold text-[#0F172A]">
                          {formatKes(report.takeHomeAfterTaxKes)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Two-column Platform & Expense Category Breakdown */}
                <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 pb-2 border-b border-slate-200">
                      Revenue by Platform
                    </h4>
                    {report.platformRows.length === 0 ? (
                      <p className="py-3 text-xs text-slate-400">No revenue sessions logged.</p>
                    ) : (
                      <table className="w-full text-xs border-collapse mt-1">
                        <thead>
                          <tr className="text-slate-500 border-b border-slate-200">
                            <th className="py-1.5 pr-2 text-left font-medium">Platform</th>
                            <th className="py-1.5 px-2 text-right font-medium">Gross USD</th>
                            <th className="py-1.5 pl-2 text-right font-medium">Net KES</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.platformRows.map((p) => (
                            <tr key={p.platform}>
                              <td className="py-2 pr-2">
                                <div className="font-medium text-[#0F172A]">{p.platform}</div>
                                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                  {p.sessions} logs · {formatDurationCompact(p.activeSeconds)}
                                </div>
                              </td>
                              <td className="py-2 px-2 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                {formatUsd(p.grossUsd)}
                              </td>
                              <td className="py-2 pl-2 text-right font-mono font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                                {formatKes(p.netKes)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 pb-2 border-b border-slate-200">
                      Expenses by Category
                    </h4>
                    {report.categoryRows.length === 0 ? (
                      <p className="py-3 text-xs text-slate-400">No expenses logged this month.</p>
                    ) : (
                      <table className="w-full text-xs border-collapse mt-1">
                        <thead>
                          <tr className="text-slate-500 border-b border-slate-200">
                            <th className="py-1.5 pr-2 text-left font-medium">Category</th>
                            <th className="py-1.5 px-2 text-right font-medium">Items</th>
                            <th className="py-1.5 pl-2 text-right font-medium">Total KES</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.categoryRows.map((c) => (
                            <tr key={c.category}>
                              <td className="py-2 pr-2 font-medium text-[#0F172A]">
                                {c.category}
                              </td>
                              <td className="py-2 px-2 text-right font-mono text-slate-500 tabular-nums">
                                {c.count}
                              </td>
                              <td className="py-2 pl-2 text-right font-mono font-semibold text-[#B91C1C] tabular-nums whitespace-nowrap">
                                −{formatKes(c.totalKes)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                {/* Itemized Expenses for Record-Keeping */}
                {report.monthExpenses.length > 0 && (
                  <div className="mt-6">
                    <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 pb-2 border-b border-slate-200">
                      Itemized Business Expenses
                    </h4>
                    <table className="w-full text-xs border-collapse mt-1">
                      <thead>
                        <tr className="text-slate-500 border-b border-slate-200">
                          <th className="py-1.5 pr-2 text-left font-medium">Date</th>
                          <th className="py-1.5 px-2 text-left font-medium">Description</th>
                          <th className="py-1.5 px-2 text-left font-medium">Category</th>
                          <th className="py-1.5 pl-2 text-right font-medium">Amount (KES)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.monthExpenses.map((ex) => (
                          <tr key={ex.id}>
                            <td className="py-1.5 pr-2 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                              {ex.date}
                            </td>
                            <td className="py-1.5 px-2 text-[#0F172A]">
                              <span className="font-medium">{ex.title}</span>
                              {ex.recurring ? (
                                <span className="ml-1.5 text-[10px] text-emerald-700">
                                  (Monthly)
                                </span>
                              ) : null}
                              {ex.note ? (
                                <span className="block text-[11px] text-slate-500">
                                  {ex.note}
                                </span>
                              ) : null}
                            </td>
                            <td className="py-1.5 px-2 text-slate-600 whitespace-nowrap">
                              {ex.category}
                            </td>
                            <td className="py-1.5 pl-2 text-right font-mono font-medium text-[#B91C1C] tabular-nums whitespace-nowrap">
                              −{formatKes(ex.amountKes)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="mt-6 border-t border-slate-200 pt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Paid payouts: <strong className="font-mono text-slate-700">{formatUsd(report.paidUsd)}</strong>
                    {' · '}
                    Pending/processing: <strong className="font-mono text-slate-700">{formatUsd(report.unpaidUsd)}</strong>
                  </span>
                  <span>
                    For personal bookkeeping &amp; tax reserve planning. Confirm filings with KRA / tax advisor.
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Modal Footer Actions (hidden when printing) */}
          <div className="print:hidden mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#64748B]">
              Uses each session&apos;s logged USD/KES rate when recorded, or current rate as fallback.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyMarkdown()}
                disabled={!hasActivity}
                className="btn-press inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.1] disabled:opacity-40"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Markdown'}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={!hasActivity}
                className="btn-press inline-flex h-9 items-center gap-2 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981] disabled:opacity-40 shadow-[0_6px_20px_-8px_rgba(0,168,89,0.55)]"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

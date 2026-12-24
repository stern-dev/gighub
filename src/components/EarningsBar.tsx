import { useState } from 'react';
import { AlertTriangle, Check, Edit3, RefreshCw } from 'lucide-react';
import { FEE_PRESETS, type AppSettings } from '../types';
import {
  formatDurationCompact,
  formatKes,
  formatUsd,
  usdToKes,
  type PeriodMetrics,
} from '../utils/format';

interface EarningsBarProps {
  today: PeriodMetrics;
  week: PeriodMetrics;
  month: PeriodMetrics;
  monthExpensesKes: number;
  pendingUsd: number;
  paidUsd: number;
  settings: AppSettings;
  syncingFx: boolean;
  onSyncFx: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  liveEarnedUsd: number;
  liveActiveSeconds: number;
}

export function EarningsBar({
  today,
  week,
  month,
  monthExpensesKes,
  pendingUsd,
  paidUsd,
  settings,
  syncingFx,
  onSyncFx,
  onUpdateSettings,
  liveEarnedUsd,
  liveActiveSeconds,
}: EarningsBarProps) {
  const [editingGoal, setEditingGoal] = useState<'daily' | 'weekly' | 'monthly' | null>(null);
  const [editingFx, setEditingFx] = useState(false);
  const [fxDraft, setFxDraft] = useState(String(settings.usdToKes.toFixed(2)));
  const [goalDraft, setGoalDraft] = useState(String(settings.dailyGoalUsd));
  const [showFeeOptions, setShowFeeOptions] = useState(false);

  const fx = settings.usdToKes;
  const feeOn = settings.deductFees;
  const feePct = settings.feePercent;

  const todayUsdWithLive = today.usd + liveEarnedUsd;
  const todaySecsWithLive = today.activeSeconds + liveActiveSeconds;
  const todayEffRate =
    todaySecsWithLive > 0 ? todayUsdWithLive / (todaySecsWithLive / 3600) : 0;

  const isLowRate =
    todaySecsWithLive >= 60 && todayEffRate < settings.minHourlyRateUsd;

  const goalPct =
    settings.dailyGoalUsd > 0
      ? Math.min(100, (todayUsdWithLive / settings.dailyGoalUsd) * 100)
      : 0;
  const remainingUsd = Math.max(0, settings.dailyGoalUsd - todayUsdWithLive);

  const weekUsdWithLive = week.usd + liveEarnedUsd;
  const weekGoalPct =
    settings.weeklyGoalUsd > 0
      ? Math.min(100, (weekUsdWithLive / settings.weeklyGoalUsd) * 100)
      : 0;

  const monthUsdWithLive = month.usd + liveEarnedUsd;
  const monthGoalPct =
    settings.monthlyGoalUsd > 0
      ? Math.min(100, (monthUsdWithLive / settings.monthlyGoalUsd) * 100)
      : 0;

  const kesOf = (usd: number) => usdToKes(usd, fx, feeOn, feePct);
  const monthNetKes = kesOf(month.usd);
  const monthProfitKes = monthNetKes - monthExpensesKes;
  const taxReserveKesMonth = Math.max(0, monthProfitKes) * (settings.taxReservePercent / 100);

  const saveFx = () => {
    const val = parseFloat(fxDraft);
    if (Number.isFinite(val) && val > 0 && val < 10000) {
      onUpdateSettings({ usdToKes: Math.round(val * 100) / 100 });
    } else {
      setFxDraft(String(settings.usdToKes.toFixed(2)));
    }
    setEditingFx(false);
  };

  const saveGoal = () => {
    if (!editingGoal) return;
    const val = parseFloat(goalDraft);
    if (Number.isFinite(val) && val >= 0 && val <= 1000000) {
      const rounded = Math.round(val * 100) / 100;
      if (editingGoal === 'daily') onUpdateSettings({ dailyGoalUsd: rounded });
      if (editingGoal === 'weekly') onUpdateSettings({ weeklyGoalUsd: rounded });
      if (editingGoal === 'monthly') onUpdateSettings({ monthlyGoalUsd: rounded });
    }
    setEditingGoal(null);
  };

  const syncedLabel = settings.fxLastSyncedAt
    ? new Date(settings.fxLastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <section
      aria-label="Earnings summary and targets"
      className="glass-panel rounded-xl overflow-hidden"
    >
      {/* Top 4-column KPI strip separated by clean specular hairlines */}
      <div className="grid grid-cols-2 lg:grid-cols-4">
        {/* Today */}
        <div className="p-4 sm:p-5 border-r border-b lg:border-b-0 border-white/[0.08]">
          <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8]">
            <span>Today</span>
            <span className="font-mono tabular-nums text-[#64748B]">
              {formatDurationCompact(today.activeSeconds)}
            </span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums">
            {formatUsd(today.usd)}
          </div>
          <div className="mt-1 font-mono text-xs text-[#34D399] tabular-nums">
            {formatKes(kesOf(today.usd))}
            {feeOn && <span className="text-[#64748B] ml-1.5">net</span>}
          </div>
        </div>

        {/* Weekly */}
        <div className="p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-white/[0.08]">
          <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8]">
            <span>This week</span>
            <span className="font-mono tabular-nums text-[#64748B]">
              {formatDurationCompact(week.activeSeconds)}
            </span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums">
            {formatUsd(week.usd)}
          </div>
          <div className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums">
            {formatKes(kesOf(week.usd))}
            {feeOn && <span className="text-[#64748B] ml-1.5">net</span>}
          </div>
        </div>

        {/* Monthly + Tax Reserve */}
        <div className="p-4 sm:p-5 border-r border-white/[0.08]">
          <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8]">
            <span>This month</span>
            <span className="font-mono tabular-nums text-[#64748B]">
              {month.count} {month.count === 1 ? 'log' : 'logs'}
            </span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums">
            {formatUsd(month.usd)}
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums">
            <span className={monthExpensesKes > 0 && monthProfitKes < 0 ? 'text-[#FB7185]' : 'text-[#94A3B8]'}>
              {monthExpensesKes > 0 ? `${formatKes(monthProfitKes)} profit` : formatKes(monthNetKes)}
            </span>
            {settings.taxReservePercent > 0 && month.usd > 0 && (
              <span className="text-[#64748B] ml-1.5">
                · tax {formatKes(taxReserveKesMonth)}
              </span>
            )}
          </div>
        </div>

        {/* Live effective rate */}
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8]">
            <span>Live rate</span>
            <span className="font-mono tabular-nums text-[#64748B]">
              min {formatUsd(settings.minHourlyRateUsd, false)}/h
            </span>
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
              isLowRate ? 'text-[#F59E0B]' : 'text-[#F8FAFC]'
            }`}
          >
            {todaySecsWithLive > 0 ? `${formatUsd(todayEffRate)}/h` : '—'}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs">
            {todaySecsWithLive === 0 ? (
              <span className="text-[#64748B]">Start a shift to track</span>
            ) : isLowRate ? (
              <>
                <AlertTriangle
                  className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]"
                  aria-hidden="true"
                />
                <span className="text-[#F59E0B] truncate">Below target rate</span>
              </>
            ) : (
              <span className="font-mono text-[#94A3B8] tabular-nums">
                {formatKes(kesOf(todayEffRate))}/h
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Inline Daily Goal + Payout Balances + FX Sync & Fee Controls */}
      <div className="border-t border-white/[0.08] bg-white/[0.015] px-4 py-3.5 sm:px-5 flex flex-col gap-3">
        {/* Progress bar row */}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
            <div className="flex items-center gap-2 text-[#94A3B8]">
              <span>Daily goal</span>
              {editingGoal === 'daily' ? (
                <form
                  className="inline-flex items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveGoal();
                  }}
                >
                  <span className="font-mono text-[#64748B]">$</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    autoFocus
                    value={goalDraft}
                    onChange={(e) => setGoalDraft(e.target.value)}
                    onBlur={saveGoal}
                    className="w-16 rounded glass-inset px-1.5 py-0.5 font-mono text-xs text-[#F8FAFC]"
                    aria-label="Daily goal in USD"
                  />
                  <button
                    type="submit"
                    className="p-0.5 text-[#34D399]"
                    aria-label="Save daily goal"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setGoalDraft(String(settings.dailyGoalUsd));
                    setEditingGoal('daily');
                  }}
                  className="inline-flex items-center gap-1 font-mono text-[#F8FAFC] hover:text-[#34D399] transition-colors tabular-nums"
                  title="Edit daily earnings goal"
                >
                  {formatUsd(todayUsdWithLive)} / {formatUsd(settings.dailyGoalUsd)}
                  <Edit3 className="h-3 w-3 text-[#64748B]" aria-hidden="true" />
                </button>
              )}
              {liveEarnedUsd > 0 && (
                <span className="text-[#FB7185] font-mono tabular-nums">
                  (+{formatUsd(liveEarnedUsd)} live)
                </span>
              )}
            </div>
            <div className="font-mono tabular-nums text-[#94A3B8]">
              {goalPct >= 100 ? (
                <span className="text-[#34D399] font-medium">
                  Goal reached ({Math.round(goalPct)}%)
                </span>
              ) : (
                <span>
                  {Math.round(goalPct)}% · {formatUsd(remainingUsd)} left (
                  {formatKes(kesOf(remainingUsd))})
                </span>
              )}
            </div>
          </div>

          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]"
            role="progressbar"
            aria-valuenow={Math.round(goalPct)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Daily earnings goal progress"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#00A859] to-[#34D399] transition-transform duration-200 origin-left"
              style={{ transform: `scaleX(${goalPct / 100})` }}
            />
          </div>

          {/* Compact Weekly & Monthly Goals */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 pt-2">
            {/* Weekly */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <div className="flex items-center gap-1.5">
                  <span>Weekly goal</span>
                  {editingGoal === 'weekly' ? (
                    <form
                      className="inline-flex items-center gap-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveGoal();
                      }}
                    >
                      <span className="font-mono text-[#64748B]">$</span>
                      <input
                        type="number"
                        min="0"
                        step="10"
                        autoFocus
                        value={goalDraft}
                        onChange={(e) => setGoalDraft(e.target.value)}
                        onBlur={saveGoal}
                        className="w-16 rounded glass-inset px-1.5 py-0.5 font-mono text-[11px] text-[#F8FAFC]"
                        aria-label="Weekly goal in USD"
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setGoalDraft(String(settings.weeklyGoalUsd));
                        setEditingGoal('weekly');
                      }}
                      className="inline-flex items-center gap-1 font-mono text-[#CBD5E1] hover:text-[#34D399] tabular-nums"
                    >
                      {formatUsd(weekUsdWithLive, false)} / {formatUsd(settings.weeklyGoalUsd, false)}
                      <Edit3 className="h-2.5 w-2.5 text-[#64748B]" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <span className="font-mono tabular-nums text-[#64748B]">
                  {Math.round(weekGoalPct)}%
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-[#34D399]/80 transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${weekGoalPct / 100})` }}
                />
              </div>
            </div>

            {/* Monthly */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <div className="flex items-center gap-1.5">
                  <span>Monthly goal</span>
                  {editingGoal === 'monthly' ? (
                    <form
                      className="inline-flex items-center gap-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveGoal();
                      }}
                    >
                      <span className="font-mono text-[#64748B]">$</span>
                      <input
                        type="number"
                        min="0"
                        step="50"
                        autoFocus
                        value={goalDraft}
                        onChange={(e) => setGoalDraft(e.target.value)}
                        onBlur={saveGoal}
                        className="w-20 rounded glass-inset px-1.5 py-0.5 font-mono text-[11px] text-[#F8FAFC]"
                        aria-label="Monthly goal in USD"
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setGoalDraft(String(settings.monthlyGoalUsd));
                        setEditingGoal('monthly');
                      }}
                      className="inline-flex items-center gap-1 font-mono text-[#CBD5E1] hover:text-[#34D399] tabular-nums"
                    >
                      {formatUsd(monthUsdWithLive, false)} / {formatUsd(settings.monthlyGoalUsd, false)}
                      <Edit3 className="h-2.5 w-2.5 text-[#64748B]" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <span className="font-mono tabular-nums text-[#64748B]">
                  {Math.round(monthGoalPct)}%
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-[#34D399]/60 transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${monthGoalPct / 100})` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Payout balance, FX sync & Fee deduction row */}
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs text-[#94A3B8]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {/* Unpaid / Paid summary */}
            <div className="inline-flex items-center gap-2 font-mono tabular-nums">
              <span className="text-[#64748B] font-sans">Unpaid:</span>
              <span className="text-[#F59E0B] font-medium">
                {formatUsd(pendingUsd)}
              </span>
              <span className="text-white/15" aria-hidden="true">·</span>
              <span className="text-[#64748B] font-sans">Paid:</span>
              <span className="text-[#34D399]">{formatUsd(paidUsd)}</span>
            </div>

            <span className="hidden sm:inline text-white/15" aria-hidden="true">|</span>

            {/* Editable USD-to-KES + Sync Live button */}
            <div className="inline-flex items-center gap-1.5">
              <span className="text-[#64748B]">FX:</span>
              {editingFx ? (
                <form
                  className="inline-flex items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveFx();
                  }}
                >
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    autoFocus
                    value={fxDraft}
                    onChange={(e) => setFxDraft(e.target.value)}
                    onBlur={saveFx}
                    className="w-20 rounded glass-inset px-1.5 py-0.5 font-mono text-xs text-[#F8FAFC]"
                    aria-label="USD to KES exchange rate"
                  />
                  <span className="font-mono text-[#94A3B8]">KES</span>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setFxDraft(settings.usdToKes.toFixed(2));
                    setEditingFx(true);
                  }}
                  className="inline-flex items-center gap-1 font-mono text-[#F8FAFC] hover:text-[#34D399] transition-colors tabular-nums"
                  title="Click to edit USD to KES rate"
                >
                  1 USD = {settings.usdToKes.toFixed(2)}
                  <Edit3 className="h-3 w-3 text-[#64748B]" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={onSyncFx}
                disabled={syncingFx}
                title={syncedLabel ? `Last synced at ${syncedLabel}` : 'Fetch live USD to KES rate'}
                className="btn-press inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#34D399] hover:bg-[#00A859]/15 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${syncingFx ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{syncingFx ? 'Syncing' : 'Sync'}</span>
              </button>
              {syncedLabel && (
                <span className="text-[11px] text-[#64748B] font-mono tabular-nums hidden xl:inline">
                  {syncedLabel}
                </span>
              )}
            </div>
          </div>

          {/* Fee deduction toggle & preset popover trigger */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateSettings({ deductFees: !feeOn })}
              role="switch"
              aria-checked={feeOn}
              className={`btn-press inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                feeOn
                  ? 'border-[#00A859]/50 bg-[#00A859]/15 text-[#34D399]'
                  : 'border-white/[0.1] bg-white/[0.04] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.07]'
              }`}
            >
              <span>
                {feeOn
                  ? `Fee deducted (${feePct.toFixed(1)}%)`
                  : 'Deduct withdrawal fees'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowFeeOptions((prev) => !prev)}
              className="btn-press rounded-md px-2 py-1 text-xs text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] whitespace-nowrap shrink-0"
            >
              {showFeeOptions ? 'Hide fee rates' : 'Edit fee %'}
            </button>
          </div>
        </div>

        {/* Inline fee preset picker */}
        {showFeeOptions && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.08]">
            <span className="text-xs text-[#64748B] mr-1">Presets:</span>
            {FEE_PRESETS.map((preset) => {
              const active =
                Math.abs(settings.feePercent - preset.percent) < 0.01 &&
                settings.feeLabel === preset.label;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      feePercent: preset.percent,
                      feeLabel: preset.label,
                      deductFees: true,
                    })
                  }
                  className={`btn-press rounded-md border px-2.5 py-1 text-xs whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#00A859]/70 bg-[#00A859]/18 text-[#34D399]'
                      : 'border-white/[0.09] bg-black/30 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]'
                  }`}
                >
                  {preset.label} · {preset.percent}%
                </button>
              );
            })}
            <label className="inline-flex items-center gap-1.5 ml-auto text-xs text-[#94A3B8]">
              <span>Custom %</span>
              <input
                type="number"
                min="0"
                max="50"
                step="0.1"
                value={settings.feePercent}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val >= 0 && val <= 50) {
                    onUpdateSettings({
                      feePercent: val,
                      feeLabel: 'Custom',
                      deductFees: true,
                    });
                  }
                }}
                className="w-16 rounded-md glass-inset px-2 py-1 font-mono text-xs text-[#F8FAFC]"
              />
            </label>
          </div>
        )}
      </div>
    </section>
  );
}

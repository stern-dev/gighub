import { useMemo, useState } from 'react';
import { Flame } from 'lucide-react';
import type { AppSettings, SessionLog } from '../types';
import {
  computeWorkStreak,
  formatDurationCompact,
  formatKes,
  formatUsd,
  isSameDay,
  usdToKes,
} from '../utils/format';

interface EarningsChartProps {
  sessions: SessionLog[];
  settings: AppSettings;
  liveEarnedUsd: number;
  liveActiveSeconds: number;
}

type ChartRange = '7d' | '30d' | 'monthly';

interface Bucket {
  key: string;
  label: string;
  fullLabel: string;
  isCurrent: boolean;
  loggedUsd: number;
  liveUsd: number;
  totalUsd: number;
  activeSeconds: number;
}

export function EarningsChart({
  sessions,
  settings,
  liveEarnedUsd,
  liveActiveSeconds,
}: EarningsChartProps) {
  const [range, setRange] = useState<ChartRange>('7d');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const streak = useMemo(() => computeWorkStreak(sessions), [sessions]);

  const buckets = useMemo<Bucket[]>(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const list: Bucket[] = [];

    if (range === '7d' || range === '30d') {
      const count = range === '7d' ? 7 : 30;
      for (let offset = count - 1; offset >= 0; offset--) {
        const d = new Date(now);
        d.setDate(now.getDate() - offset);
        const isCurrent = offset === 0;

        let loggedUsd = 0;
        let activeSeconds = 0;

        for (const s of sessions) {
          const sd = new Date(s.endedAt);
          if (Number.isNaN(sd.getTime())) continue;
          if (isSameDay(sd, d)) {
            loggedUsd += s.earnedUsd;
            activeSeconds += s.activeSeconds;
          }
        }

        const liveUsd = isCurrent ? liveEarnedUsd : 0;
        const secsWithLive = isCurrent ? activeSeconds + liveActiveSeconds : activeSeconds;

        list.push({
          key: d.toISOString().slice(0, 10),
          label: isCurrent
            ? 'Today'
            : range === '7d'
            ? d.toLocaleDateString('en-US', { weekday: 'short' })
            : offset % 7 === 0 || offset === count - 1
            ? `${d.getMonth() + 1}/${d.getDate()}`
            : '',
          fullLabel: d.toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          }),
          isCurrent,
          loggedUsd,
          liveUsd,
          totalUsd: loggedUsd + liveUsd,
          activeSeconds: secsWithLive,
        });
      }
      return list;
    }

    // Monthly (last 6 months)
    for (let offset = 5; offset >= 0; offset--) {
      const mDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const y = mDate.getFullYear();
      const m = mDate.getMonth();
      const isCurrent = offset === 0;

      let loggedUsd = 0;
      let activeSeconds = 0;

      for (const s of sessions) {
        const sd = new Date(s.endedAt);
        if (Number.isNaN(sd.getTime())) continue;
        if (sd.getFullYear() === y && sd.getMonth() === m) {
          loggedUsd += s.earnedUsd;
          activeSeconds += s.activeSeconds;
        }
      }

      const liveUsd = isCurrent ? liveEarnedUsd : 0;
      const secsWithLive = isCurrent ? activeSeconds + liveActiveSeconds : activeSeconds;

      list.push({
        key: `${y}-${String(m + 1).padStart(2, '0')}`,
        label: mDate.toLocaleDateString('en-US', { month: 'short' }),
        fullLabel: mDate.toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        }),
        isCurrent,
        loggedUsd,
        liveUsd,
        totalUsd: loggedUsd + liveUsd,
        activeSeconds: secsWithLive,
      });
    }
    return list;
  }, [range, sessions, liveEarnedUsd, liveActiveSeconds]);

  const totalUsd = buckets.reduce((acc, b) => acc + b.totalUsd, 0);
  const goalRef =
    range === 'monthly' ? settings.monthlyGoalUsd : settings.dailyGoalUsd;

  // Daily average & goal pace forecast
  const activeDayAvg = useMemo(() => {
    if (range === 'monthly') {
      const monthsWithWork = buckets.filter((b) => b.totalUsd > 0).length;
      return monthsWithWork > 0 ? totalUsd / monthsWithWork : 0;
    }
    return totalUsd / buckets.length;
  }, [range, buckets, totalUsd]);

  const goalDelta =
    range !== 'monthly' && settings.dailyGoalUsd > 0
      ? activeDayAvg - settings.dailyGoalUsd
      : 0;

  const maxVal = Math.max(
    goalRef > 0 ? goalRef * 1.15 : 0,
    ...buckets.map((b) => b.totalUsd),
    range === 'monthly' ? 100 : 20
  );

  // SVG geometry
  const chartW = 360;
  const chartH = 128;
  const padTop = 14;
  const padBottom = 6;
  const innerH = chartH - padTop - padBottom;
  const slotW = chartW / buckets.length;
  const barW = range === '30d' ? Math.max(5, slotW - 4) : range === '7d' ? 24 : 28;

  const goalY =
    goalRef > 0 && goalRef <= maxVal
      ? padTop + innerH - (goalRef / maxVal) * innerH
      : null;

  const safeIdx =
    hoveredIdx !== null && hoveredIdx < buckets.length
      ? hoveredIdx
      : buckets.length - 1;
  const activeBucket = buckets[safeIdx];
  const activeKes = usdToKes(
    activeBucket.totalUsd,
    settings.usdToKes,
    settings.deductFees,
    settings.feePercent
  );

  const rangeTitle =
    range === '7d'
      ? '7-Day Earnings'
      : range === '30d'
      ? '30-Day Earnings'
      : 'Monthly Earnings';

  return (
    <section
      aria-label={`${rangeTitle} trend`}
      className="glass-panel rounded-xl p-4 sm:p-5 flex flex-col gap-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[#F8FAFC]">
              {rangeTitle}
            </h2>
            {streak > 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-mono text-[#F59E0B] tabular-nums">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                {streak}d streak
              </span>
            )}
          </div>
          <p className="mt-0.5 font-mono text-xs text-[#94A3B8] tabular-nums">
            {activeBucket.fullLabel} ·{' '}
            <span className="text-[#F8FAFC] font-medium">
              {formatUsd(activeBucket.totalUsd)}
            </span>{' '}
            ({formatKes(activeKes)})
            {activeBucket.activeSeconds > 0
              ? ` · ${formatDurationCompact(activeBucket.activeSeconds)}`
              : ''}
          </p>
        </div>

        <div
          className="inline-flex rounded-lg border border-white/[0.09] bg-black/35 p-0.5 shrink-0"
          role="group"
          aria-label="Chart range"
        >
          {(
            [
              { id: '7d', label: '7D' },
              { id: '30d', label: '30D' },
              { id: 'monthly', label: '6M' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setRange(item.id);
                setHoveredIdx(null);
              }}
              className={`btn-press rounded-md px-2 py-1 text-[11px] font-medium ${
                range === item.id
                  ? 'bg-white/[0.12] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Period total & pace summary line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8] font-mono tabular-nums">
        <span>
          Total:{' '}
          <span className="font-semibold text-[#34D399]">{formatUsd(totalUsd)}</span>
        </span>
        {range !== 'monthly' ? (
          <span>
            Avg {formatUsd(activeDayAvg)}/d
            {settings.dailyGoalUsd > 0 && (
              <span
                className={goalDelta >= 0 ? 'text-[#34D399]' : 'text-[#F59E0B]'}
              >
                {' '}
                ·{' '}
                {goalDelta >= 0
                  ? 'hitting goal'
                  : `need +${formatUsd(Math.abs(goalDelta))}/d`}
              </span>
            )}
          </span>
        ) : (
          <span>
            Avg {formatUsd(activeDayAvg)}/mo
          </span>
        )}
      </div>

      {totalUsd === 0 ? (
        <div className="flex h-[138px] items-center justify-center rounded-lg glass-inset px-4 text-center text-xs text-[#64748B]">
          Log a shift to see your {rangeTitle.toLowerCase()} trend.
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label={`Bar chart for ${rangeTitle}`}
            >
              <defs>
                <linearGradient id="kenyaBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34D399" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#00A859" stopOpacity="0.45" />
                </linearGradient>
                <linearGradient id="kenyaBarMuted" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.62" />
                  <stop offset="100%" stopColor="#006B38" stopOpacity="0.24" />
                </linearGradient>
                <linearGradient id="goalHitGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6EE7B7" stopOpacity="1" />
                  <stop offset="100%" stopColor="#00A859" stopOpacity="0.6" />
                </linearGradient>
              </defs>

              <line
                x1={0}
                y1={padTop + innerH}
                x2={chartW}
                y2={padTop + innerH}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />

              {goalY !== null && (
                <>
                  <line
                    x1={0}
                    y1={goalY}
                    x2={chartW}
                    y2={goalY}
                    stroke="rgba(248,250,252,0.22)"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                  />
                  <text
                    x={chartW - 2}
                    y={goalY - 4}
                    textAnchor="end"
                    fill="rgba(148,163,184,0.8)"
                    fontSize="8.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    Goal {formatUsd(goalRef, false)}
                  </text>
                </>
              )}

              {buckets.map((bucket, idx) => {
                const cx = idx * slotW + slotW / 2;
                const x = cx - barW / 2;
                const totalH =
                  bucket.totalUsd > 0
                    ? Math.max(4, (bucket.totalUsd / maxVal) * innerH)
                    : 0;
                const loggedH =
                  bucket.loggedUsd > 0
                    ? Math.max(3, (bucket.loggedUsd / maxVal) * innerH)
                    : 0;
                const y = padTop + innerH - totalH;
                const yLogged = padTop + innerH - loggedH;
                const hitGoal = goalRef > 0 && bucket.totalUsd >= goalRef;
                const isSelected = idx === safeIdx;

                return (
                  <g
                    key={bucket.key}
                    className="cursor-pointer"
                    tabIndex={0}
                    role="button"
                    aria-label={`${bucket.fullLabel}: ${formatUsd(bucket.totalUsd)}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                  >
                    <rect
                      x={idx * slotW}
                      y={0}
                      width={slotW}
                      height={chartH}
                      fill="transparent"
                    />
                    {isSelected && (
                      <rect
                        x={cx - barW / 2 - (range === '30d' ? 1.5 : 4)}
                        y={padTop - 2}
                        width={barW + (range === '30d' ? 3 : 8)}
                        height={innerH + 4}
                        rx="5"
                        fill="rgba(255,255,255,0.045)"
                      />
                    )}
                    {bucket.totalUsd === 0 && (
                      <rect
                        x={x + Math.min(4, barW * 0.2)}
                        y={padTop + innerH - 2}
                        width={Math.max(2, barW - Math.min(8, barW * 0.4))}
                        height={2}
                        rx="1"
                        fill="rgba(255,255,255,0.12)"
                      />
                    )}
                    {loggedH > 0 && (
                      <rect
                        x={x}
                        y={bucket.liveUsd > 0 ? yLogged : y}
                        width={barW}
                        height={bucket.liveUsd > 0 ? loggedH : totalH}
                        rx={range === '30d' ? 2 : 4}
                        fill={
                          hitGoal
                            ? 'url(#goalHitGrad)'
                            : isSelected || bucket.isCurrent
                            ? 'url(#kenyaBarGrad)'
                            : 'url(#kenyaBarMuted)'
                        }
                      />
                    )}
                    {bucket.liveUsd > 0 && totalH > loggedH && (
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={Math.max(3, totalH - loggedH - 1)}
                        rx={range === '30d' ? 1.5 : 3}
                        fill="rgba(200, 30, 50, 0.72)"
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div
            className={`grid text-center ${
              range === '7d'
                ? 'grid-cols-7'
                : range === 'monthly'
                ? 'grid-cols-6'
                : 'grid-cols-[repeat(30,minmax(0,1fr))]'
            }`}
          >
            {buckets.map((bucket, idx) => (
              <button
                key={bucket.key}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                className={`text-[10px] font-medium whitespace-nowrap transition-colors ${
                  idx === safeIdx
                    ? 'text-[#F8FAFC]'
                    : bucket.isCurrent
                    ? 'text-[#34D399]'
                    : 'text-[#64748B]'
                }`}
              >
                {bucket.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

import { useMemo, useState } from 'react';
import type { AppSettings, SessionLog } from '../types';
import {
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

interface DayBucket {
  key: string;
  label: string;
  fullLabel: string;
  isToday: boolean;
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
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const days = useMemo<DayBucket[]>(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const list: DayBucket[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const isToday = offset === 0;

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

      const liveUsd = isToday ? liveEarnedUsd : 0;
      const secsWithLive = isToday ? activeSeconds + liveActiveSeconds : activeSeconds;

      list.push({
        key: d.toISOString().slice(0, 10),
        label: isToday
          ? 'Today'
          : d.toLocaleDateString('en-US', { weekday: 'short' }),
        fullLabel: d.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }),
        isToday,
        loggedUsd,
        liveUsd,
        totalUsd: loggedUsd + liveUsd,
        activeSeconds: secsWithLive,
      });
    }

    return list;
  }, [sessions, liveEarnedUsd, liveActiveSeconds]);

  const total7dUsd = days.reduce((acc, d) => acc + d.totalUsd, 0);
  const maxVal = Math.max(
    settings.dailyGoalUsd > 0 ? settings.dailyGoalUsd * 1.15 : 0,
    ...days.map((d) => d.totalUsd),
    20
  );

  // SVG geometry
  const chartW = 360;
  const chartH = 128;
  const padTop = 14;
  const padBottom = 6;
  const innerH = chartH - padTop - padBottom;
  const slotW = chartW / 7;
  const barW = 24;

  const goalY =
    settings.dailyGoalUsd > 0 && settings.dailyGoalUsd <= maxVal
      ? padTop + innerH - (settings.dailyGoalUsd / maxVal) * innerH
      : null;

  const activeIndex = hoveredIdx ?? 6; // Default highlight Today
  const activeDay = days[activeIndex];
  const activeKes = usdToKes(
    activeDay.totalUsd,
    settings.usdToKes,
    settings.deductFees,
    settings.feePercent
  );

  return (
    <section
      aria-label="Last 7 days earnings trend"
      className="glass-panel rounded-xl p-4 sm:p-5 flex flex-col gap-3.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            7-Day Earnings
          </h2>
          <p className="mt-0.5 font-mono text-xs text-[#94A3B8] tabular-nums">
            {activeDay.fullLabel} ·{' '}
            <span className="text-[#F8FAFC] font-medium">
              {formatUsd(activeDay.totalUsd)}
            </span>{' '}
            ({formatKes(activeKes)})
            {activeDay.activeSeconds > 0
              ? ` · ${formatDurationCompact(activeDay.activeSeconds)}`
              : ''}
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[11px] text-[#64748B]">7-day total</div>
          <div className="font-mono text-sm font-semibold text-[#34D399] tabular-nums">
            {formatUsd(total7dUsd)}
          </div>
        </div>
      </div>

      {total7dUsd === 0 ? (
        <div className="flex h-[138px] items-center justify-center rounded-lg glass-inset px-4 text-center text-xs text-[#64748B]">
          Log your first shift this week to see your daily earnings trend.
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label="Bar chart of daily earnings over the last 7 days"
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

              {/* Baseline */}
              <line
                x1={0}
                y1={padTop + innerH}
                x2={chartW}
                y2={padTop + innerH}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />

              {/* Subtle dashed daily goal reference line */}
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
                    Goal {formatUsd(settings.dailyGoalUsd, false)}
                  </text>
                </>
              )}

              {/* Bars */}
              {days.map((day, idx) => {
                const cx = idx * slotW + slotW / 2;
                const x = cx - barW / 2;
                const totalH =
                  day.totalUsd > 0
                    ? Math.max(4, (day.totalUsd / maxVal) * innerH)
                    : 0;
                const loggedH =
                  day.loggedUsd > 0
                    ? Math.max(3, (day.loggedUsd / maxVal) * innerH)
                    : 0;
                const y = padTop + innerH - totalH;
                const yLogged = padTop + innerH - loggedH;
                const hitGoal =
                  settings.dailyGoalUsd > 0 &&
                  day.totalUsd >= settings.dailyGoalUsd;
                const isSelected = idx === activeIndex;

                return (
                  <g
                    key={day.key}
                    className="cursor-pointer"
                    tabIndex={0}
                    role="button"
                    aria-label={`${day.fullLabel}: ${formatUsd(day.totalUsd)}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                  >
                    {/* Invisible hit zone */}
                    <rect
                      x={idx * slotW}
                      y={0}
                      width={slotW}
                      height={chartH}
                      fill="transparent"
                    />

                    {/* Faint vertical hover band */}
                    {isSelected && (
                      <rect
                        x={cx - barW / 2 - 4}
                        y={padTop - 2}
                        width={barW + 8}
                        height={innerH + 4}
                        rx="6"
                        fill="rgba(255,255,255,0.035)"
                      />
                    )}

                    {/* Empty day tick */}
                    {day.totalUsd === 0 && (
                      <rect
                        x={x + 4}
                        y={padTop + innerH - 2}
                        width={barW - 8}
                        height={2}
                        rx="1"
                        fill="rgba(255,255,255,0.12)"
                      />
                    )}

                    {/* Logged portion */}
                    {loggedH > 0 && (
                      <rect
                        x={x}
                        y={day.liveUsd > 0 ? yLogged : y}
                        width={barW}
                        height={day.liveUsd > 0 ? loggedH : totalH}
                        rx="4"
                        fill={
                          hitGoal
                            ? 'url(#goalHitGrad)'
                            : isSelected || day.isToday
                            ? 'url(#kenyaBarGrad)'
                            : 'url(#kenyaBarMuted)'
                        }
                        className="transition-opacity duration-150"
                      />
                    )}

                    {/* Live active session sliver on top of Today */}
                    {day.liveUsd > 0 && totalH > loggedH && (
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={Math.max(3, totalH - loggedH - 1)}
                        rx="3"
                        fill="rgba(200, 30, 50, 0.72)"
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Day labels */}
          <div className="grid grid-cols-7 text-center">
            {days.map((day, idx) => (
              <button
                key={day.key}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                className={`text-[11px] font-medium transition-colors ${
                  idx === activeIndex
                    ? 'text-[#F8FAFC]'
                    : day.isToday
                    ? 'text-[#34D399]'
                    : 'text-[#64748B]'
                }`}
              >
                {day.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

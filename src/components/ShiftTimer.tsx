import { useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Minus,
  Maximize2,
  Minimize2,
  Timer,
} from 'lucide-react';
import {
  DEFAULT_PLATFORM_OPTIONS,
  TASK_TYPES,
  type ActiveTimerState,
  type AppSettings,
  type PayMode,
  type TaskType,
} from '../types';
import {
  formatClock,
  formatDurationCompact,
  formatKes,
  formatUsd,
  usdToKes,
} from '../utils/format';

interface ShiftTimerProps {
  timer: ActiveTimerState;
  activeSeconds: number;
  idleSeconds: number;
  liveEarnedUsd: number;
  settings: AppSettings;
  platformChoices: string[];
  activePlatforms: string[];
  onStartOrResume: () => void;
  onPauseIdle: () => void;
  onReset: () => void;
  onLogSession: () => void;
  onUpdateTimer: (patch: Partial<ActiveTimerState>) => void;
  onPlatformChange: (platform: string) => void;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
}

export function ShiftTimer({
  timer,
  activeSeconds,
  idleSeconds,
  liveEarnedUsd,
  settings,
  platformChoices,
  activePlatforms,
  onStartOrResume,
  onPauseIdle,
  onReset,
  onLogSession,
  onUpdateTimer,
  onPlatformChange,
  focusMode = false,
  onToggleFocusMode,
}: ShiftTimerProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const isRunning = timer.status === 'running';
  const isPaused = timer.status === 'paused';
  const hasElapsed = activeSeconds > 0 || idleSeconds > 0;

  const sessionEffectiveHourly =
    activeSeconds >= 10
      ? liveEarnedUsd / (activeSeconds / 3600)
      : timer.payMode === 'hourly'
      ? timer.rateUsd
      : 0;

  const isSessionLowRate =
    activeSeconds >= 30 &&
    sessionEffectiveHourly > 0 &&
    sessionEffectiveHourly < settings.minHourlyRateUsd;

  const liveKes = usdToKes(
    liveEarnedUsd,
    settings.usdToKes,
    settings.deductFees,
    settings.feePercent
  );

  const mergedPlatforms = Array.from(
    new Set([...platformChoices, ...DEFAULT_PLATFORM_OPTIONS])
  );

  const pomoEnabled = Boolean(timer.pomodoroEnabled);
  const pomoWorkMins = timer.pomodoroMinutes ?? 25;
  const pomoBreakMins = timer.pomodoroBreakMinutes ?? 5;
  const pomoCycleSec = Math.max(60, pomoWorkMins * 60);
  const pomoElapsedSec = activeSeconds % pomoCycleSec;
  const pomoRemainingSec = pomoCycleSec - pomoElapsedSec;
  const pomoPct = Math.min(100, (pomoElapsedSec / pomoCycleSec) * 100);
  const pomoSprintNum = Math.floor(activeSeconds / pomoCycleSec) + 1;

  const handleResetClick = () => {
    if (activeSeconds > 15 && !confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    setConfirmReset(false);
    onReset();
  };

  const haloStyle = isRunning
    ? 'bg-[radial-gradient(ellipse_at_25%_50%,rgba(0,168,89,0.22),transparent_62%)] opacity-100'
    : isPaused
    ? 'bg-[radial-gradient(ellipse_at_25%_50%,rgba(200,30,50,0.20),transparent_62%)] opacity-100'
    : 'bg-[radial-gradient(ellipse_at_25%_50%,rgba(255,255,255,0.04),transparent_60%)] opacity-70';

  return (
    <section
      aria-label="Active shift and task timer"
      className={`relative glass-panel rounded-xl p-4 sm:p-5 flex flex-col gap-4 overflow-hidden transition-colors duration-300 ${
        isRunning ? 'timer-border-pulse' : ''
      }`}
    >
      {/* Subtle state-reactive warm glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${haloStyle} ${
          isRunning ? 'timer-halo-pulse' : ''
        }`}
      />

      {/* Header row */}
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Active Shift Timer
          </h2>
          {isRunning && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#34D399]">
              <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
                <span className="tracking-dot-ring absolute inline-flex h-full w-full rounded-full bg-[#34D399]" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981]" />
              </span>
              Tracking
            </span>
          )}
          {isPaused && (
            <span className="text-xs font-medium text-[#FB7185]">
              Idle / Paused
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Pay Mode segmented control */}
          <div
            className="inline-flex items-center rounded-lg border border-white/[0.09] bg-black/35 p-0.5"
            role="group"
            aria-label="Pay mode"
          >
            {(['hourly', 'per-task'] as PayMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateTimer({ payMode: mode })}
                className={`btn-press rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  timer.payMode === mode
                    ? 'bg-white/[0.12] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {mode === 'hourly' ? 'Hourly' : 'Per task'}
              </button>
            ))}
          </div>

          {onToggleFocusMode && (
            <button
              type="button"
              onClick={onToggleFocusMode}
              title={focusMode ? 'Exit compact focus mode' : 'Enter compact split-screen focus mode'}
              aria-label={focusMode ? 'Exit focus mode' : 'Enter focus mode'}
              className={`btn-press inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                focusMode
                  ? 'border-[#00A859]/50 bg-[#00A859]/18 text-[#34D399]'
                  : 'border-white/[0.1] bg-white/[0.04] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.08]'
              }`}
            >
              {focusMode ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Exit Focus</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Focus</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Quick Active Project Switcher */}
      {activePlatforms.length > 1 && (
        <div
          className="relative flex items-center gap-1.5 overflow-x-auto pb-0.5"
          role="group"
          aria-label="Quick switch active platform"
        >
          <span className="text-[11px] text-[#64748B] mr-1 whitespace-nowrap shrink-0">
            Quick switch:
          </span>
          {activePlatforms.slice(0, 6).map((name) => {
            const active = timer.platform === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => onPlatformChange(name)}
                className={`btn-press rounded-md border px-2.5 py-1 text-xs whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#00A859]/55 bg-[#00A859]/18 text-[#34D399]'
                    : 'border-white/[0.08] bg-white/[0.03] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.07]'
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Stopwatch & Live Earnings readout (+ quick Per-Task batch counter) */}
      <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-4 py-4 border-y border-white/[0.08]">
        <div>
          <div
            className={`font-mono text-4xl sm:text-5xl font-semibold tracking-tight tabular-nums leading-none transition-colors duration-200 ${
              isRunning
                ? 'text-[#F8FAFC] timer-glow-pulse'
                : isPaused
                ? 'text-[#F8FAFC] drop-shadow-[0_0_22px_rgba(200,30,50,0.26)]'
                : 'text-[#F8FAFC]'
            }`}
          >
            {formatClock(activeSeconds)}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
            <span>
              Idle:{' '}
              <span className="font-mono tabular-nums text-[#F8FAFC]">
                {formatDurationCompact(idleSeconds)}
              </span>
            </span>
            {timer.payMode === 'per-task' && activeSeconds >= 10 && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    isSessionLowRate ? 'text-[#F59E0B]' : 'text-[#94A3B8]'
                  }
                >
                  Pace:{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {formatUsd(sessionEffectiveHourly)}/hr
                  </span>
                </span>
              </>
            )}
            {isSessionLowRate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[#F59E0B]">
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Below {formatUsd(settings.minHourlyRateUsd, false)}/hr target
                </span>
              </>
            )}
          </div>
          {pomoEnabled && (
            <div className="mt-3 max-w-xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#CBD5E1]">
                <span className="inline-flex items-center gap-1 text-[#34D399]">
                  <Timer className="h-3 w-3" aria-hidden="true" />
                  Sprint #{pomoSprintNum}
                </span>
                <span>
                  {formatClock(pomoRemainingSec).replace(/^00:/, '')} left · {pomoBreakMins}m break
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#00A859] to-[#34D399] origin-left transition-transform duration-300"
                  style={{ transform: `scaleX(${pomoPct / 100})` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-end justify-between sm:justify-end gap-4">
          {/* Quick +1 Batch Counter for Per-Task mode */}
          {timer.payMode === 'per-task' && (
            <div className="flex flex-col items-start sm:items-end gap-1">
              <span className="text-[11px] text-[#64748B]">Tasks done</span>
              <div className="inline-flex items-center rounded-lg border border-white/[0.12] bg-black/40 p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTimer({
                      taskCount: Math.max(1, timer.taskCount - 1),
                    })
                  }
                  aria-label="Decrease task count"
                  className="btn-press flex h-8 w-8 items-center justify-center rounded-md text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.08]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[2.25rem] text-center font-mono text-base font-semibold text-[#F8FAFC] tabular-nums">
                  {timer.taskCount}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTimer({ taskCount: timer.taskCount + 1 })
                  }
                  aria-label="Add completed task"
                  className="btn-press flex h-8 items-center gap-1 rounded-md bg-[#00A859]/20 px-2.5 text-xs font-semibold text-[#34D399] hover:bg-[#00A859]/32"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>1</span>
                </button>
              </div>
            </div>
          )}

          <div className="text-right">
            <div className="text-xs text-[#64748B]">Session earned</div>
            <div className="mt-0.5 font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-[#34D399] tabular-nums leading-none">
              {formatUsd(liveEarnedUsd)}
            </div>
            <div className="mt-1.5 font-mono text-xs text-[#94A3B8] tabular-nums">
              {formatKes(liveKes)}
              {settings.deductFees ? ' net' : ' gross'}
            </div>
          </div>
        </div>
      </div>

      {/* Platform, Task Type, Rate & Note Inputs */}
      <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
          <span>Platform</span>
          <select
            value={timer.platform}
            onChange={(e) => onPlatformChange(e.target.value)}
            className="h-10 rounded-lg glass-inset px-2.5 text-sm text-[#F8FAFC]"
          >
            {mergedPlatforms.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
          <span>Task type</span>
          <select
            value={timer.taskType}
            onChange={(e) =>
              onUpdateTimer({ taskType: e.target.value as TaskType })
            }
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
          <span>
            {timer.payMode === 'hourly' ? 'Rate (USD / hr)' : 'Pay (USD / task)'}
          </span>
          <input
            type="number"
            min="0"
            step="0.5"
            value={timer.rateUsd === 0 ? '' : timer.rateUsd}
            placeholder="0.00"
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              onUpdateTimer({
                rateUsd: Number.isFinite(v) && v >= 0 ? v : 0,
              });
            }}
            className="h-10 rounded-lg glass-inset px-3 font-mono text-sm text-[#F8FAFC] tabular-nums"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
          <span>Session note</span>
          <input
            type="text"
            value={timer.note}
            placeholder={
              timer.payMode === 'per-task'
                ? 'e.g. Fixed milestone batch'
                : 'e.g. Prompt batch #12'
            }
            onChange={(e) => onUpdateTimer({ note: e.target.value })}
            className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
          />
        </label>
      </div>

      {timer.platform === 'Custom' && (
        <label className="relative flex flex-col gap-1.5 text-xs text-[#94A3B8] max-w-sm">
          <span>Custom platform name</span>
          <input
            type="text"
            value={timer.customPlatform}
            placeholder="e.g. Direct client, Toptal"
            onChange={(e) => onUpdateTimer({ customPlatform: e.target.value })}
            className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
          />
        </label>
      )}

      {/* Action buttons */}
      <div className="relative flex flex-wrap items-center gap-2.5 pt-1">
        {!isRunning ? (
          <button
            type="button"
            onClick={onStartOrResume}
            className="btn-press inline-flex h-11 flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg bg-[#00A859] px-5 text-sm font-semibold text-[#F8FAFC] hover:bg-[#10B981] shadow-[0_8px_24px_-8px_rgba(0,168,89,0.55)] whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>{isPaused ? 'Resume Shift' : 'Start Shift'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onPauseIdle}
            className="btn-press inline-flex h-11 flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg border border-[#C81E32]/60 bg-[#C81E32]/20 px-5 text-sm font-semibold text-[#FECDD3] hover:bg-[#C81E32]/32 whitespace-nowrap shrink-0"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
            <span>Pause / Idle</span>
          </button>
        )}

        <button
          type="button"
          onClick={onLogSession}
          disabled={!hasElapsed}
          className={`btn-press inline-flex h-11 flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg border px-5 text-sm font-medium whitespace-nowrap shrink-0 ${
            hasElapsed
              ? 'border-white/[0.14] bg-white/[0.06] text-[#F8FAFC] hover:bg-white/[0.12] hover:border-white/[0.22]'
              : 'border-white/[0.06] bg-white/[0.02] text-[#475569] cursor-not-allowed'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>Log Session</span>
        </button>

        <button
          type="button"
          onClick={handleResetClick}
          disabled={!hasElapsed}
          className={`btn-press inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap shrink-0 ${
            confirmReset
              ? 'bg-[#C81E32]/25 text-[#FECDD3] border border-[#C81E32]/50'
              : hasElapsed
              ? 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]'
              : 'text-[#475569] cursor-not-allowed'
          }`}
          title={confirmReset ? 'Click again to discard current timer' : 'Reset timer'}
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>{confirmReset ? 'Confirm Reset' : 'Reset'}</span>
        </button>

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={() => onUpdateTimer({ pomodoroEnabled: !pomoEnabled })}
            className={`btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              pomoEnabled
                ? 'border-[#00A859]/50 bg-[#00A859]/15 text-[#34D399]'
                : 'border-white/[0.08] bg-white/[0.03] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
            title="Toggle optional Pomodoro sprint countdown"
          >
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sprint</span>
          </button>
          {pomoEnabled && (
            <select
              aria-label="Sprint interval"
              value={`${pomoWorkMins}/${pomoBreakMins}`}
              onChange={(e) => {
                const [w, b] = e.target.value.split('/').map(Number);
                onUpdateTimer({ pomodoroMinutes: w, pomodoroBreakMinutes: b });
              }}
              className="h-9 rounded-lg glass-inset px-2 font-mono text-xs text-[#F8FAFC]"
            >
              <option value="25/5">25/5</option>
              <option value="50/10">50/10</option>
              <option value="90/15">90/15</option>
            </select>
          )}
          <span className="hidden xl:inline ml-2 text-xs text-[#64748B] whitespace-nowrap">
            Space · L
          </span>
        </div>
      </div>
    </section>
  );
}

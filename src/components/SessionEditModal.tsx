import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import {
  PAYOUT_STATUSES,
  PAYOUT_STATUS_LABEL,
  TASK_TYPES,
  type AppSettings,
  type PayMode,
  type PayoutStatus,
  type SessionLog,
  type TaskType,
} from '../types';
import { formatKes, formatUsd, usdToKes } from '../utils/format';

interface SessionEditModalProps {
  session: SessionLog | null;
  settings: AppSettings;
  platformChoices: string[];
  onClose: () => void;
  onSave: (updated: SessionLog) => void;
}

export function SessionEditModal({
  session,
  settings,
  platformChoices,
  onClose,
  onSave,
}: SessionEditModalProps) {
  const [platform, setPlatform] = useState('');
  const [taskType, setTaskType] = useState<TaskType>('AI Training');
  const [payMode, setPayMode] = useState<PayMode>('hourly');
  const [rateUsd, setRateUsd] = useState('0');
  const [taskCount, setTaskCount] = useState('1');
  const [activeMins, setActiveMins] = useState('0');
  const [idleMins, setIdleMins] = useState('0');
  const [payoutStatus, setPayoutStatus] = useState<PayoutStatus>('pending');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!session) return;
    setPlatform(session.platform);
    setTaskType(session.taskType);
    setPayMode(session.payMode);
    setRateUsd(String(session.rateUsd));
    setTaskCount(String(session.taskCount));
    setActiveMins(String(Math.round((session.activeSeconds / 60) * 10) / 10));
    setIdleMins(String(Math.round((session.idleSeconds / 60) * 10) / 10));
    setPayoutStatus(session.payoutStatus || 'pending');
    setNote(session.note);
  }, [session]);

  if (!session) return null;

  const rate = Math.max(0, parseFloat(rateUsd) || 0);
  const count = Math.max(1, parseInt(taskCount, 10) || 1);
  const activeSecs = Math.max(0, Math.round((parseFloat(activeMins) || 0) * 60));
  const idleSecs = Math.max(0, Math.round((parseFloat(idleMins) || 0) * 60));
  const earnedUsd =
    Math.round(
      (payMode === 'hourly' ? (activeSecs / 3600) * rate : rate * count) * 100
    ) / 100;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: SessionLog = {
      ...session,
      platform: platform.trim() || session.platform,
      taskType,
      payMode,
      rateUsd: rate,
      taskCount: count,
      activeSeconds: activeSecs,
      idleSeconds: idleSecs,
      earnedUsd,
      payoutStatus,
      paidAt:
        payoutStatus === 'paid'
          ? session.paidAt ?? new Date().toISOString()
          : undefined,
      note: note.trim(),
    };
    onSave(updated);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-session-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="glass-panel-strong modal-enter relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl"
      >
        <div className="kenya-hairline h-[2px] w-full" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <h2 id="edit-session-title" className="text-base font-semibold text-[#F8FAFC]">
            Edit Logged Session
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session editor"
            className="p-1 rounded-md text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Platform</span>
              <input
                type="text"
                required
                list="edit-session-platforms"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F8FAFC]"
              />
              <datalist id="edit-session-platforms">
                {platformChoices.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Task type</span>
              <select
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as TaskType)}
                className="h-10 rounded-lg glass-inset px-2.5 text-sm text-[#F8FAFC]"
              >
                {TASK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Pay mode</span>
              <select
                value={payMode}
                onChange={(e) => setPayMode(e.target.value as PayMode)}
                className="h-10 rounded-lg glass-inset px-2 text-sm text-[#F8FAFC]"
              >
                <option value="hourly">Hourly</option>
                <option value="per-task">Per task</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>{payMode === 'hourly' ? 'USD / hr' : 'USD / task'}</span>
              <input
                type="number"
                min="0"
                step="0.25"
                value={rateUsd}
                onChange={(e) => setRateUsd(e.target.value)}
                className="h-10 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Active (min)</span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={activeMins}
                onChange={(e) => setActiveMins(e.target.value)}
                className="h-10 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>{payMode === 'per-task' ? 'Tasks' : 'Idle (min)'}</span>
              {payMode === 'per-task' ? (
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={taskCount}
                  onChange={(e) => setTaskCount(e.target.value)}
                  className="h-10 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
                />
              ) : (
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={idleMins}
                  onChange={(e) => setIdleMins(e.target.value)}
                  className="h-10 rounded-lg glass-inset px-2.5 font-mono text-sm text-[#F8FAFC]"
                />
              )}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Payout status</span>
              <select
                value={payoutStatus}
                onChange={(e) =>
                  setPayoutStatus(e.target.value as PayoutStatus)
                }
                className="h-10 rounded-lg glass-inset px-2.5 text-sm text-[#F8FAFC]"
              >
                {PAYOUT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {PAYOUT_STATUS_LABEL[st]}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col justify-end rounded-lg glass-inset px-3 py-2">
              <div className="text-[11px] text-[#64748B]">Recalculated pay</div>
              <div className="font-mono text-sm font-semibold text-[#34D399] tabular-nums">
                {formatUsd(earnedUsd)} ·{' '}
                <span className="text-[#CBD5E1] font-normal">
                  {formatKes(
                    usdToKes(
                      earnedUsd,
                      settings.usdToKes,
                      settings.deductFees,
                      settings.feePercent
                    )
                  )}
                </span>
              </div>
            </div>
          </div>

          <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
            <span>Note</span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional description"
              className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F8FAFC]"
            />
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="btn-press h-9 rounded-lg px-3.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-press h-9 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981]"
            >
              Save Changes
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

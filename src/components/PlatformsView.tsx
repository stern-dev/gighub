import { useState } from 'react';
import {
  CalendarClock,
  Plus,
  ExternalLink,
  Pencil,
  Trash2,
  Play,
  Search,
  X,
} from 'lucide-react';
import {
  PLATFORM_STATUSES,
  type PlatformItem,
  type PlatformStatus,
} from '../types';
import {
  formatUsd,
  getTargetDateCue,
  localDateKey,
  makeId,
  sanitizeUrl,
} from '../utils/format';

interface PlatformsViewProps {
  platforms: PlatformItem[];
  onAdd: (item: PlatformItem) => void;
  onUpdate: (item: PlatformItem) => void;
  onDelete: (id: string) => void;
  onStartShift: (platformName: string, defaultRateUsd: number) => void;
}

const STATUS_TEXT_CLASS: Record<PlatformStatus, string> = {
  Active: 'text-[#34D399]',
  'Assessment Pending': 'text-[#F59E0B]',
  Waitlisted: 'text-[#94A3B8]',
  Applied: 'text-[#60A5FA]',
};

function addDaysFromToday(days: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return localDateKey(d);
}

const CUE_CLASS = {
  overdue: 'text-[#FB7185] font-medium',
  soon: 'text-[#F59E0B] font-medium',
  normal: 'text-[#94A3B8]',
} as const;

export function PlatformsView({
  platforms,
  onAdd,
  onUpdate,
  onDelete,
  onStartShift,
}: PlatformsViewProps) {
  const [filter, setFilter] = useState<'All' | 'Follow-ups' | PlatformStatus>('All');
  const [query, setQuery] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [status, setStatus] = useState<PlatformStatus>('Applied');
  const [portalUrl, setPortalUrl] = useState('');
  const [defaultRateUsd, setDefaultRateUsd] = useState('20');
  const [payoutSchedule, setPayoutSchedule] = useState('');
  const [feePercent, setFeePercent] = useState('3.5');
  const [holdDays, setHoldDays] = useState('7');
  const [appliedDate, setAppliedDate] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');

  const openNew = () => {
    setEditingId(null);
    setName('');
    setStatus('Applied');
    setPortalUrl('');
    setDefaultRateUsd('20');
    setPayoutSchedule('');
    setFeePercent('3.5');
    setHoldDays('7');
    setAppliedDate(localDateKey());
    setFollowUpDate(addDaysFromToday(7));
    setNotes('');
    setEditorOpen(true);
  };

  const openEdit = (item: PlatformItem) => {
    setEditingId(item.id);
    setName(item.name);
    setStatus(item.status);
    setPortalUrl(item.portalUrl);
    setDefaultRateUsd(String(item.defaultRateUsd));
    setPayoutSchedule(item.payoutSchedule);
    setFeePercent(item.feePercent !== undefined ? String(item.feePercent) : '');
    setHoldDays(item.holdDays !== undefined ? String(item.holdDays) : '');
    setAppliedDate(item.appliedDate ?? '');
    setFollowUpDate(item.followUpDate ?? '');
    setNotes(item.notes);
    setEditorOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const rate = parseFloat(defaultRateUsd);
    const parsedFee = feePercent.trim() === '' ? undefined : parseFloat(feePercent);
    const parsedHold = holdDays.trim() === '' ? undefined : parseInt(holdDays, 10);
    const cleanFee =
      parsedFee !== undefined && Number.isFinite(parsedFee) && parsedFee >= 0 && parsedFee < 99
        ? Math.round(parsedFee * 10) / 10
        : undefined;
    const cleanHold =
      parsedHold !== undefined && Number.isFinite(parsedHold) && parsedHold >= 0 && parsedHold <= 365
        ? parsedHold
        : undefined;
    const cleanApplied = appliedDate.trim() || undefined;
    const cleanFollowUp = followUpDate.trim() || undefined;
    const now = new Date().toISOString();

    if (editingId) {
      const prev = platforms.find((p) => p.id === editingId);
      if (prev) {
        onUpdate({
          ...prev,
          name: name.trim(),
          status,
          portalUrl: sanitizeUrl(portalUrl),
          defaultRateUsd: Number.isFinite(rate) && rate >= 0 ? rate : 0,
          payoutSchedule: payoutSchedule.trim(),
          ...(cleanFee !== undefined ? { feePercent: cleanFee } : { feePercent: undefined }),
          ...(cleanHold !== undefined ? { holdDays: cleanHold } : { holdDays: undefined }),
          appliedDate: cleanApplied,
          followUpDate: cleanFollowUp,
          notes: notes.trim(),
          updatedAt: now,
        });
      }
    } else {
      onAdd({
        id: makeId('plat'),
        name: name.trim(),
        status,
        portalUrl: sanitizeUrl(portalUrl),
        defaultRateUsd: Number.isFinite(rate) && rate >= 0 ? rate : 0,
        payoutSchedule: payoutSchedule.trim(),
        ...(cleanFee !== undefined ? { feePercent: cleanFee } : {}),
        ...(cleanHold !== undefined ? { holdDays: cleanHold } : {}),
        ...(cleanApplied ? { appliedDate: cleanApplied } : {}),
        ...(cleanFollowUp ? { followUpDate: cleanFollowUp } : {}),
        notes: notes.trim(),
        updatedAt: now,
      });
    }
    setEditorOpen(false);
  };

  const handleSnoozeFollowUp = (item: PlatformItem, days = 7) => {
    const base = item.followUpDate ? new Date(`${item.followUpDate}T12:00:00`) : new Date();
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const start = Number.isNaN(base.getTime()) || base < today ? today : base;
    start.setDate(start.getDate() + days);
    onUpdate({
      ...item,
      followUpDate: localDateKey(start),
      updatedAt: new Date().toISOString(),
    });
  };

  const q = query.trim().toLowerCase();
  const isDueFollowUp = (p: PlatformItem) => {
    if (p.status === 'Active' || !p.followUpDate) return false;
    const cue = getTargetDateCue(p.followUpDate);
    return cue !== null && (cue.tone === 'overdue' || cue.tone === 'soon');
  };

  const filtered = platforms
    .filter((p) => {
      if (filter === 'All') return true;
      if (filter === 'Follow-ups') return isDueFollowUp(p);
      return p.status === filter;
    })
    .filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.payoutSchedule.toLowerCase().includes(q) ||
        p.notes.toLowerCase().includes(q)
      );
    });

  const activeCount = platforms.filter((p) => p.status === 'Active').length;
  const pendingCount = platforms.filter(
    (p) => p.status === 'Assessment Pending'
  ).length;
  const dueFollowUpCount = platforms.filter(isDueFollowUp).length;
  const overdueFollowUpCount = platforms.filter((p) => {
    if (p.status === 'Active' || !p.followUpDate) return false;
    return getTargetDateCue(p.followUpDate)?.tone === 'overdue';
  }).length;
  const conversionPct =
    platforms.length > 0 ? Math.round((activeCount / platforms.length) * 100) : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#F1F5F9]">
            Platform & Application Pipeline
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            {activeCount} active · {pendingCount} pending ·{' '}
            <span className="font-mono tabular-nums text-[#34D399]">
              {conversionPct}% win rate
            </span>
            {dueFollowUpCount > 0 && (
              <>
                {' · '}
                <span
                  className={`font-mono tabular-nums ${
                    overdueFollowUpCount > 0 ? 'text-[#FB7185]' : 'text-[#F59E0B]'
                  }`}
                >
                  {dueFollowUpCount} follow-up{dueFollowUpCount === 1 ? '' : 's'} due
                </span>
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#00A859] px-4 text-sm font-semibold text-[#F8FAFC] hover:bg-[#10B981] shadow-[0_6px_20px_-8px_rgba(0,168,89,0.55)] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Platform
        </button>
      </div>

      {/* Inline Editor */}
      {editorOpen && (
        <form
          onSubmit={handleSave}
          className="glass-panel-strong rounded-xl p-4 sm:p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F1F5F9]">
              {editingId ? 'Edit Platform' : 'New Platform / Gig'}
            </h2>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="p-1 text-[#64748B] hover:text-[#F1F5F9]"
              aria-label="Close form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Platform / Client name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. DataAnnotation"
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F1F5F9]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PlatformStatus)}
                className="h-10 rounded-lg glass-inset px-2.5 text-sm text-[#F1F5F9]"
              >
                {PLATFORM_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Default rate (USD/hr)</span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={defaultRateUsd}
                onChange={(e) => setDefaultRateUsd(e.target.value)}
                className="h-10 rounded-lg glass-inset px-3 font-mono text-sm text-[#F1F5F9]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Portal URL</span>
              <input
                type="text"
                value={portalUrl}
                onChange={(e) => setPortalUrl(e.target.value)}
                placeholder="https://..."
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F1F5F9]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Payout schedule & method</span>
              <input
                type="text"
                value={payoutSchedule}
                onChange={(e) => setPayoutSchedule(e.target.value)}
                placeholder="e.g. Weekly · Payoneer"
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F1F5F9]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Platform / payout fee (%)</span>
              <input
                type="number"
                min="0"
                max="50"
                step="0.1"
                value={feePercent}
                onChange={(e) => setFeePercent(e.target.value)}
                placeholder="e.g. 10"
                className="h-10 rounded-lg glass-inset px-3 font-mono text-sm text-[#F1F5F9]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Payout hold (days)</span>
              <input
                type="number"
                min="0"
                max="120"
                step="1"
                value={holdDays}
                onChange={(e) => setHoldDays(e.target.value)}
                placeholder="e.g. 7"
                className="h-10 rounded-lg glass-inset px-3 font-mono text-sm text-[#F1F5F9]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Applied date</span>
              <input
                type="date"
                value={appliedDate}
                onChange={(e) => setAppliedDate(e.target.value)}
                className="h-10 rounded-lg glass-inset px-2.5 font-mono text-xs text-[#F1F5F9]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Follow-up reminder date</span>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="h-10 rounded-lg glass-inset px-2.5 font-mono text-xs text-[#F1F5F9]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8] sm:col-span-2">
              <span>Qualification / test notes</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Pass Python assessment"
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F1F5F9]"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="h-9 rounded-lg px-3.5 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#171D24]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981]"
            >
              {editingId ? 'Save Changes' : 'Add Platform'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter platforms or payout notes"
            className="h-10 w-full rounded-lg glass-inset pl-9 pr-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
          {(['All', ...PLATFORM_STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter(s)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                filter === s
                  ? 'bg-white/[0.12] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#171D24]'
              }`}
            >
              {s}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFilter('Follow-ups')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              filter === 'Follow-ups'
                ? 'bg-[#F59E0B]/20 text-[#FCD34D] border border-[#F59E0B]/40'
                : overdueFollowUpCount > 0
                ? 'text-[#FB7185] hover:bg-[#C81E32]/15'
                : dueFollowUpCount > 0
                ? 'text-[#F59E0B] hover:bg-[#F59E0B]/10'
                : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#171D24]'
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            {dueFollowUpCount > 0 ? `Follow-ups · ${dueFollowUpCount}` : 'Follow-ups'}
          </button>
        </div>
      </div>

      {/* Compact single-surface table / rows */}
      <section className="glass-panel rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#94A3B8]">
            No platforms found for this filter.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07]">
            {filtered.map((item) => {
              const followUpCue =
                item.status !== 'Active' && item.followUpDate
                  ? getTargetDateCue(item.followUpDate)
                  : null;
              const isActionableCue =
                followUpCue !== null &&
                (followUpCue.tone === 'overdue' || followUpCue.tone === 'soon');

              return (
              <div
                key={item.id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-4 py-3.5 sm:px-5 hover:bg-white/[0.04] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="text-sm font-semibold text-[#F1F5F9]">
                      {item.name}
                    </span>
                    <span className="text-[#475569]" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`text-xs font-medium ${STATUS_TEXT_CLASS[item.status]}`}
                    >
                      {item.status}
                    </span>
                    <span className="text-[#475569]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-xs text-[#CBD5E1] tabular-nums">
                      {formatUsd(item.defaultRateUsd, false)}/hr
                    </span>
                    {typeof item.feePercent === 'number' && (
                      <>
                        <span className="text-[#475569]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
                          {item.feePercent}% fee
                        </span>
                      </>
                    )}
                    {typeof item.holdDays === 'number' && (
                      <>
                        <span className="text-[#475569]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
                          {item.holdDays}d hold
                        </span>
                      </>
                    )}
                    {followUpCue && (
                      <>
                        <span className="text-[#475569]" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-xs tabular-nums ${CUE_CLASS[followUpCue.tone]}`}
                        >
                          <CalendarClock className="h-3 w-3" aria-hidden="true" />
                          {followUpCue.tone === 'normal'
                            ? `Follow up ${item.followUpDate}`
                            : `Follow up: ${followUpCue.label}`}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-[#94A3B8]">
                    {item.payoutSchedule || 'Payout schedule not set'}
                    {item.appliedDate ? ` · Applied ${item.appliedDate}` : ''}
                    {item.notes ? ` — ${item.notes}` : ''}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label={`Status for ${item.name}`}
                    value={item.status}
                    onChange={(e) =>
                      onUpdate({
                        ...item,
                        status: e.target.value as PlatformStatus,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="h-8 rounded-md glass-inset px-2 text-xs text-[#CBD5E1]"
                  >
                    {PLATFORM_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  {isActionableCue && (
                    <button
                      type="button"
                      onClick={() => handleSnoozeFollowUp(item, 7)}
                      title="Snooze follow-up reminder by 7 days"
                      className="btn-press inline-flex h-8 items-center gap-1 rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2 text-xs font-mono text-[#FCD34D] hover:bg-[#F59E0B]/20 whitespace-nowrap"
                    >
                      +7d
                    </button>
                  )}

                  {item.status === 'Active' && (
                    <button
                      type="button"
                      onClick={() =>
                        onStartShift(item.name, item.defaultRateUsd)
                      }
                      className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#00A859]/45 bg-[#00A859]/15 px-2.5 text-xs font-medium text-[#34D399] hover:bg-[#00A859]/25 whitespace-nowrap"
                    >
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                      Start
                    </button>
                  )}

                  {item.portalUrl && (
                    <a
                      href={item.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-press inline-flex h-8 items-center gap-1 rounded-md border border-white/[0.12] bg-white/[0.04] px-2.5 text-xs text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-white/[0.09] whitespace-nowrap"
                    >
                      Portal
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    aria-label={`Edit ${item.name}`}
                    className="p-1.5 rounded-md text-[#64748B] hover:text-[#F1F5F9] hover:bg-[#171D24]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    aria-label={`Delete ${item.name}`}
                    className="p-1.5 rounded-md text-[#64748B] hover:text-[#FB7185] hover:bg-[#F43F5E]/10"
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
    </div>
  );
}

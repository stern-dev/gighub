import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  ExpenseItem,
  PlatformItem,
  SessionLog,
  SnippetItem,
} from '../types';
import {
  draftProposalReply,
  summarizeEarningsPeriod,
  type DraftTone,
  type EarningsInsightSummary,
} from '../services/aiClient';
import {
  formatDurationCompact,
  formatKes,
  formatUsd,
  getStartOfMonth,
  makeId,
} from '../utils/format';
import { copyToClipboard } from '../utils/storage';

export type AIHelperMode = 'draft' | 'summary';

interface AIHelperModalProps {
  open: boolean;
  mode: AIHelperMode;
  initialSnippetId?: string | null;
  onClose: () => void;
  snippets: SnippetItem[];
  sessions: SessionLog[];
  platforms: PlatformItem[];
  expenses: ExpenseItem[];
  settings: AppSettings;
  onSaveSnippet: (item: SnippetItem) => void;
  onToast: (text: string, tone?: 'success' | 'warning' | 'info') => void;
}

type SummaryRange = '7d' | '30d' | 'month';

export function AIHelperModal({
  open,
  mode: initialMode,
  initialSnippetId = null,
  onClose,
  snippets,
  sessions,
  platforms,
  expenses,
  settings,
  onSaveSnippet,
  onToast,
}: AIHelperModalProps) {
  const [mode, setMode] = useState<AIHelperMode>(initialMode);

  // Draft state
  const [selectedSnippetId, setSelectedSnippetId] = useState<string>('');
  const [brief, setBrief] = useState('');
  const [tone, setTone] = useState<DraftTone>('Concise');
  const [rateNote, setRateNote] = useState('');
  const [draftOutput, setDraftOutput] = useState('');
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [draftCopied, setDraftCopied] = useState(false);

  // Summary state
  const [range, setRange] = useState<SummaryRange>('7d');
  const [summary, setSummary] = useState<EarningsInsightSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summaryCopied, setSummaryCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    if (initialSnippetId) {
      setSelectedSnippetId(initialSnippetId);
    } else if (!selectedSnippetId) {
      const preferred = snippets.find(
        (s) => s.category === 'Cover Letters' || s.category === 'Client Replies'
      );
      if (preferred) setSelectedSnippetId(preferred.id);
    }
    setDraftError(null);
    setSummaryError(null);
  }, [open, initialMode, initialSnippetId, snippets, selectedSnippetId]);

  const platformMeta = useMemo(() => {
    const map = new Map<string, PlatformItem>();
    for (const p of platforms) map.set(p.name.toLowerCase(), p);
    return map;
  }, [platforms]);

  const periodSnapshot = useMemo(() => {
    const now = Date.now();
    const monthStart = getStartOfMonth().getTime();
    const inRange = (ms: number) => {
      if (Number.isNaN(ms)) return false;
      if (range === '7d') return now - ms <= 7 * 86400_000;
      if (range === '30d') return now - ms <= 30 * 86400_000;
      return ms >= monthStart;
    };

    const filteredSessions = sessions.filter((s) => inRange(new Date(s.endedAt).getTime()));
    const filteredExpenses = expenses.filter((ex) =>
      inRange(new Date(`${ex.date}T12:00:00`).getTime())
    );

    let totalUsd = 0;
    let totalNetUsd = 0;
    let totalSeconds = 0;
    let pendingUsd = 0;
    let paidUsd = 0;

    const byPlat = new Map<string, { usd: number; netUsd: number; secs: number }>();
    const byTask = new Map<string, { usd: number; netUsd: number; secs: number }>();

    for (const s of filteredSessions) {
      const meta = platformMeta.get(s.platform.toLowerCase());
      const feePct =
        meta && typeof meta.feePercent === 'number'
          ? meta.feePercent
          : s.feePercentAtLog ?? settings.feePercent;
      const netUsd = settings.deductFees ? s.earnedUsd * (1 - feePct / 100) : s.earnedUsd;
      totalUsd += s.earnedUsd;
      totalNetUsd += netUsd;
      totalSeconds += s.activeSeconds;
      if (s.payoutStatus === 'paid') paidUsd += s.earnedUsd;
      else pendingUsd += s.earnedUsd;

      const p = byPlat.get(s.platform) ?? { usd: 0, netUsd: 0, secs: 0 };
      p.usd += s.earnedUsd;
      p.netUsd += netUsd;
      p.secs += s.activeSeconds;
      byPlat.set(s.platform, p);

      const t = byTask.get(s.taskType) ?? { usd: 0, netUsd: 0, secs: 0 };
      t.usd += s.earnedUsd;
      t.netUsd += netUsd;
      t.secs += s.activeSeconds;
      byTask.set(s.taskType, t);
    }

    const totalNetKes = totalNetUsd * settings.usdToKes;
    const totalExpensesKes = filteredExpenses.reduce((sum, ex) => sum + ex.amountKes, 0);
    const netProfitKes = totalNetKes - totalExpensesKes;
    const taxReserveKes =
      Math.max(0, netProfitKes) * (settings.taxReservePercent / 100);

    const toRows = (m: Map<string, { usd: number; netUsd: number; secs: number }>) =>
      Array.from(m.entries())
        .map(([label, v]) => {
          const hrs = v.secs / 3600;
          return {
            label,
            netHourlyUsd: hrs > 0 ? Math.round((v.netUsd / hrs) * 100) / 100 : 0,
            totalUsd: Math.round(v.usd * 100) / 100,
            hours: Math.round(hrs * 100) / 100,
          };
        })
        .sort((a, b) => b.netHourlyUsd - a.netHourlyUsd)
        .slice(0, 5);

    const periodLabel =
      range === '7d' ? 'Last 7 days' : range === '30d' ? 'Last 30 days' : 'This month';

    return {
      periodLabel,
      sessionsCount: filteredSessions.length,
      totalSeconds,
      activeHours: totalSeconds / 3600,
      totalUsd,
      totalNetKes,
      totalExpensesKes,
      netProfitKes,
      taxReservePercent: settings.taxReservePercent,
      taxReserveKes,
      usdToKes: settings.usdToKes,
      dailyGoalUsd: settings.dailyGoalUsd,
      pendingUsd,
      paidUsd,
      topPlatforms: toRows(byPlat),
      topTaskTypes: toRows(byTask),
    };
  }, [range, sessions, expenses, platformMeta, settings]);

  if (!open) return null;

  const selectedSnippet = snippets.find((s) => s.id === selectedSnippetId);

  const handleGenerateDraft = async () => {
    if (!brief.trim()) {
      setDraftError('Paste the client message or job brief first.');
      return;
    }
    setDraftLoading(true);
    setDraftError(null);
    try {
      const draft = await draftProposalReply({
        brief: brief.trim(),
        tone,
        baseSnippet: selectedSnippet?.content,
        rateNote: rateNote.trim() || undefined,
        userName: settings.invoiceSenderName.trim() || undefined,
      });
      setDraftOutput(draft);
    } catch (err) {
      setDraftError(
        err instanceof Error ? err.message : 'Failed to generate draft.'
      );
    } finally {
      setDraftLoading(false);
    }
  };

  const handleCopyDraft = async () => {
    if (!draftOutput.trim()) return;
    const ok = await copyToClipboard(draftOutput);
    if (ok) {
      setDraftCopied(true);
      onToast('Copied drafted reply', 'success');
      window.setTimeout(() => setDraftCopied(false), 1800);
    } else {
      onToast('Clipboard blocked — copy manually from the text box', 'warning');
    }
  };

  const handleSaveDraftAsSnippet = () => {
    if (!draftOutput.trim()) return;
    const shortBrief = brief.trim().split('\n')[0].slice(0, 38).trim();
    onSaveSnippet({
      id: makeId('snip'),
      title: shortBrief ? `Reply: ${shortBrief}` : 'AI Proposal Draft',
      category: 'Client Replies',
      tags: ['draft', tone.toLowerCase()],
      content: draftOutput.trim(),
      pinned: false,
      copyCount: 0,
      updatedAt: new Date().toISOString(),
    });
    onToast('Saved draft to Snippets', 'success');
  };

  const handleGenerateSummary = async () => {
    if (periodSnapshot.sessionsCount === 0) {
      setSummaryError('Log at least one session in this period to analyze.');
      return;
    }
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const result = await summarizeEarningsPeriod({
        periodLabel: periodSnapshot.periodLabel,
        sessionsCount: periodSnapshot.sessionsCount,
        activeHours: periodSnapshot.activeHours,
        totalUsd: periodSnapshot.totalUsd,
        totalNetKes: periodSnapshot.totalNetKes,
        totalExpensesKes: periodSnapshot.totalExpensesKes,
        netProfitKes: periodSnapshot.netProfitKes,
        taxReservePercent: periodSnapshot.taxReservePercent,
        taxReserveKes: periodSnapshot.taxReserveKes,
        usdToKes: periodSnapshot.usdToKes,
        dailyGoalUsd: periodSnapshot.dailyGoalUsd,
        pendingUsd: periodSnapshot.pendingUsd,
        paidUsd: periodSnapshot.paidUsd,
        topPlatforms: periodSnapshot.topPlatforms,
        topTaskTypes: periodSnapshot.topTaskTypes,
      });
      setSummary(result);
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : 'Failed to generate insights.'
      );
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleCopySummary = async () => {
    if (!summary) return;
    const text = [
      `# ${periodSnapshot.periodLabel} Insights`,
      summary.headline,
      '',
      ...summary.highlights.map((h) => `- ${h}`),
      '',
      `Best ROI: ${summary.topOpportunity}`,
      `Tax & Costs: ${summary.taxNote}`,
      `Next Shift Focus: ${summary.nextShiftAction}`,
    ].join('\n');
    const ok = await copyToClipboard(text);
    if (ok) {
      setSummaryCopied(true);
      onToast('Copied earnings summary', 'success');
      window.setTimeout(() => setSummaryCopied(false), 1800);
    } else {
      onToast('Clipboard blocked — select text manually', 'warning');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-helper-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong modal-enter relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl">
        <div className="kenya-hairline sticky top-0 z-10 h-[2px] w-full" aria-hidden="true" />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
              <h2 id="ai-helper-title" className="text-base font-semibold text-[#F8FAFC]">
                {mode === 'draft' ? 'Proposal & Reply Drafter' : 'Earnings Insights'}
              </h2>
            </div>
            <div
              className="inline-flex rounded-lg border border-white/[0.09] bg-black/35 p-0.5"
              role="tablist"
              aria-label="Assistant mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'draft'}
                onClick={() => setMode('draft')}
                className={`btn-press rounded-md px-2.5 py-1 text-xs font-medium ${
                  mode === 'draft'
                    ? 'bg-white/[0.12] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Draft Reply
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'summary'}
                onClick={() => setMode('summary')}
                className={`btn-press rounded-md px-2.5 py-1 text-xs font-medium ${
                  mode === 'summary'
                    ? 'bg-white/[0.12] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Insights
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close helper dialog"
            className="p-1 rounded-md text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode: Proposal / Reply Drafter */}
        {mode === 'draft' && (
          <div className="p-5 flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>Base snippet (optional style reference)</span>
                <select
                  value={selectedSnippetId}
                  onChange={(e) => setSelectedSnippetId(e.target.value)}
                  className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
                >
                  <option value="">None — draft fresh</option>
                  {snippets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.category})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>Tone</span>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.09] bg-black/35 p-0.5 h-9">
                  {(['Concise', 'Warm', 'Technical'] as DraftTone[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTone(t)}
                      className={`btn-press rounded-md text-xs font-medium ${
                        tone === t
                          ? 'bg-white/[0.12] text-[#F8FAFC]'
                          : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </label>
            </div>

            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Job post or client message</span>
              <textarea
                rows={4}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                placeholder="Paste the Upwork job brief, client follow-up, or project requirements..."
                className="rounded-lg glass-inset p-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
              />
            </label>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <label className="flex-1 flex flex-col gap-1.5 text-xs text-[#94A3B8]">
                <span>Rate / availability note (optional)</span>
                <input
                  type="text"
                  value={rateNote}
                  onChange={(e) => setRateNote(e.target.value)}
                  placeholder="e.g. $25/hr, available 20 hrs/wk starting Monday"
                  className="h-9 rounded-lg glass-inset px-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B]"
                />
              </label>
              <button
                type="button"
                onClick={handleGenerateDraft}
                disabled={draftLoading || !brief.trim()}
                className="btn-press inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981] disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                {draftLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Drafting...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    {draftOutput ? 'Regenerate Draft' : 'Generate Draft'}
                  </>
                )}
              </button>
            </div>

            {draftError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#C81E32]/40 bg-[#C81E32]/12 px-3.5 py-2.5 text-xs text-[#FECDD3]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#FB7185]" />
                <div className="flex-1">{draftError}</div>
                <button
                  type="button"
                  onClick={handleGenerateDraft}
                  className="font-medium text-[#F8FAFC] underline shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {draftOutput && (
              <div className="flex flex-col gap-2.5 pt-2 border-t border-white/[0.08]">
                <label className="text-xs font-medium text-[#CBD5E1]">
                  Ready-to-send draft (editable)
                </label>
                <textarea
                  rows={7}
                  value={draftOutput}
                  onChange={(e) => setDraftOutput(e.target.value)}
                  className="rounded-lg bg-black/45 border border-white/[0.1] p-3 text-sm leading-relaxed text-[#F8FAFC]"
                />
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleSaveDraftAsSnippet}
                    className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.1]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5 text-[#34D399]" />
                    Save as Snippet
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyDraft}
                    className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981]"
                  >
                    {draftCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Draft
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Mode: Weekly / Monthly Earnings Insights */}
        {mode === 'summary' && (
          <div className="p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="inline-flex rounded-lg border border-white/[0.09] bg-black/35 p-0.5"
                role="group"
                aria-label="Summary period"
              >
                {(
                  [
                    { id: '7d', label: 'Last 7 days' },
                    { id: '30d', label: 'Last 30 days' },
                    { id: 'month', label: 'This month' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setRange(item.id);
                      setSummary(null);
                      setSummaryError(null);
                    }}
                    className={`btn-press rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      range === item.id
                        ? 'bg-white/[0.12] text-[#F8FAFC]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleGenerateSummary}
                disabled={summaryLoading || periodSnapshot.sessionsCount === 0}
                className="btn-press inline-flex h-9 items-center gap-2 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981] disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                {summaryLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Analyzing...
                  </>
                ) : summary ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Regenerate
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Generate Insights
                  </>
                )}
              </button>
            </div>

            {/* Compact Snapshot Strip */}
            <div className="rounded-lg glass-inset px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#94A3B8]">
              <span>
                <span className="text-[#F8FAFC]">{periodSnapshot.sessionsCount}</span>{' '}
                logs
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <span className="text-[#F8FAFC]">
                  {formatDurationCompact(periodSnapshot.totalSeconds)}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <span className="text-[#F8FAFC]">{formatUsd(periodSnapshot.totalUsd)}</span>{' '}
                gross
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Net{' '}
                <span
                  className={
                    periodSnapshot.netProfitKes >= 0
                      ? 'text-[#34D399]'
                      : 'text-[#FB7185]'
                  }
                >
                  {formatKes(periodSnapshot.netProfitKes)}
                </span>
              </span>
              {periodSnapshot.topPlatforms[0] && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Top:{' '}
                    <span className="text-[#F8FAFC]">
                      {periodSnapshot.topPlatforms[0].label}
                    </span>{' '}
                    ({formatUsd(periodSnapshot.topPlatforms[0].netHourlyUsd)}/h)
                  </span>
                </>
              )}
            </div>

            {periodSnapshot.sessionsCount === 0 && (
              <div className="rounded-lg border border-white/[0.08] p-6 text-center text-xs text-[#64748B]">
                No logged sessions in {periodSnapshot.periodLabel.toLowerCase()}. Pick a
                wider range or log a shift first.
              </div>
            )}

            {summaryError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#C81E32]/40 bg-[#C81E32]/12 px-3.5 py-2.5 text-xs text-[#FECDD3]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#FB7185]" />
                <div className="flex-1">{summaryError}</div>
                <button
                  type="button"
                  onClick={handleGenerateSummary}
                  className="font-medium text-[#F8FAFC] underline shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {summary && (
              <div className="rounded-xl border border-[#00A859]/25 bg-[#00A859]/[0.05] p-4 space-y-3.5">
                <p className="text-sm font-semibold text-[#F8FAFC] leading-snug">
                  {summary.headline}
                </p>

                <ul className="space-y-1.5 text-xs text-[#CBD5E1] list-disc pl-4">
                  {summary.highlights.map((line, i) => (
                    <li key={i} className="leading-relaxed">
                      {line}
                    </li>
                  ))}
                </ul>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.08] text-xs">
                  <div>
                    <div className="text-[11px] font-medium text-[#34D399]">
                      Best-paying opportunity
                    </div>
                    <p className="mt-0.5 text-[#CBD5E1] leading-relaxed">
                      {summary.topOpportunity}
                    </p>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-[#F59E0B]">
                      Tax &amp; expense check
                    </div>
                    <p className="mt-0.5 text-[#CBD5E1] leading-relaxed">
                      {summary.taxNote}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#CBD5E1] max-w-md">
                    <span className="font-medium text-[#F8FAFC]">Next shift: </span>
                    {summary.nextShiftAction}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.06] px-3 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.12] shrink-0"
                  >
                    {summaryCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#34D399]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Summary
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  FilePlus2,
  Pencil,
  Plus,
  Printer,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  INVOICE_STATUSES,
  INVOICE_STATUS_LABEL,
  type AppSettings,
  type InvoiceLineItem,
  type InvoiceStatus,
  type PlatformItem,
  type SavedInvoice,
  type SessionLog,
} from '../types';
import {
  formatDurationCompact,
  formatKes,
  formatUsd,
  localDateKey,
  makeId,
} from '../utils/format';
import { copyToClipboard } from '../utils/storage';

interface InvoiceModalProps {
  open: boolean;
  onClose: () => void;
  sessions: SessionLog[];
  platforms: PlatformItem[];
  invoices: SavedInvoice[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSaveInvoice: (invoice: SavedInvoice, isNew: boolean) => void;
  onUpdateInvoiceStatus: (
    id: string,
    status: InvoiceStatus,
    markSessionsPaid?: boolean
  ) => void;
  onDeleteInvoice: (id: string) => void;
  onToast: (text: string, tone?: 'success' | 'warning' | 'info') => void;
}

function addDaysKey(dateStr: string, days: number): string {
  const base = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(base.getTime())) return localDateKey();
  base.setDate(base.getDate() + days);
  return localDateKey(base);
}

function formatReadableDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

const STATUS_STYLE: Record<InvoiceStatus, string> = {
  draft: 'text-[#94A3B8]',
  sent: 'text-[#60A5FA]',
  paid: 'text-[#34D399]',
};

export function InvoiceModal({
  open,
  onClose,
  sessions,
  platforms,
  invoices,
  settings,
  onUpdateSettings,
  onSaveInvoice,
  onUpdateInvoiceStatus,
  onDeleteInvoice,
  onToast,
}: InvoiceModalProps) {
  const sessionPlatforms = useMemo(
    () => Array.from(new Set(sessions.map((s) => s.platform))),
    [sessions]
  );

  const platformFeeMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of platforms) {
      if (typeof p.feePercent === 'number') {
        map.set(p.name.toLowerCase(), p.feePercent);
      }
    }
    return map;
  }, [platforms]);

  const [tab, setTab] = useState<'builder' | 'history'>('builder');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingNumber, setEditingNumber] = useState<string | null>(null);

  const todayKey = localDateKey();
  const [selectedPlatform, setSelectedPlatform] = useState<string>('All');
  const [onlyUnpaid, setOnlyUnpaid] = useState(true);
  const [clientName, setClientName] = useState('');
  const [issuedDate, setIssuedDate] = useState(todayKey);
  const [dueDate, setDueDate] = useState(() => addDaysKey(todayKey, 14));
  const [status, setStatus] = useState<InvoiceStatus>('draft');
  const [feePercent, setFeePercent] = useState<number>(
    settings.deductFees ? settings.feePercent : 0
  );
  const [taxPercent, setTaxPercent] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [customLines, setCustomLines] = useState<InvoiceLineItem[]>([]);
  const [loadedSessionIds, setLoadedSessionIds] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);

  // Sync platform default fee when switching platform in new invoice builder
  useEffect(() => {
    if (editingId) return;
    if (selectedPlatform !== 'All') {
      const matched = platformFeeMap.get(selectedPlatform.toLowerCase());
      if (typeof matched === 'number') {
        setFeePercent(matched);
      }
    }
  }, [selectedPlatform, platformFeeMap, editingId]);

  if (!open) return null;

  const filteredSessions = loadedSessionIds
    ? sessions
        .filter((s) => loadedSessionIds.includes(s.id))
        .sort((a, b) => new Date(a.endedAt).getTime() - new Date(b.endedAt).getTime())
    : sessions
        .filter((s) =>
          selectedPlatform === 'All' ? true : s.platform === selectedPlatform
        )
        .filter((s) => (onlyUnpaid ? s.payoutStatus !== 'paid' : true))
        .sort((a, b) => new Date(a.endedAt).getTime() - new Date(b.endedAt).getTime());

  const sessionsSubtotal = filteredSessions.reduce((acc, s) => acc + s.earnedUsd, 0);
  const customSubtotal = customLines.reduce(
    (acc, line) => acc + Math.max(0, line.quantity) * Math.max(0, line.rateUsd),
    0
  );
  const subtotalUsd = Math.round((sessionsSubtotal + customSubtotal) * 100) / 100;
  const totalSeconds = filteredSessions.reduce((acc, s) => acc + s.activeSeconds, 0);

  const safeFee = Math.max(0, Math.min(99, Number(feePercent) || 0));
  const safeTax = Math.max(0, Math.min(80, Number(taxPercent) || 0));
  const feeAmountUsd = Math.round(subtotalUsd * (safeFee / 100) * 100) / 100;
  const taxAmountUsd = Math.round(subtotalUsd * (safeTax / 100) * 100) / 100;
  const totalUsd = Math.max(
    0,
    Math.round((subtotalUsd - feeAmountUsd - taxAmountUsd) * 100) / 100
  );
  const totalKes = totalUsd * settings.usdToKes;

  const invoiceNumber = editingNumber ?? `GH-${settings.nextInvoiceSeq}`;
  const resolvedClient =
    clientName.trim() ||
    (selectedPlatform !== 'All' ? selectedPlatform : 'Client / Platform');

  const sortedInvoices = [...invoices].sort((a, b) =>
    b.issuedDate.localeCompare(a.issuedDate)
  );

  const hasContent = filteredSessions.length > 0 || customLines.some((l) => l.description.trim());

  const resetBuilder = () => {
    const tk = localDateKey();
    setEditingId(null);
    setEditingNumber(null);
    setLoadedSessionIds(null);
    setSelectedPlatform('All');
    setOnlyUnpaid(true);
    setClientName('');
    setIssuedDate(tk);
    setDueDate(addDaysKey(tk, 14));
    setStatus('draft');
    setFeePercent(settings.deductFees ? settings.feePercent : 0);
    setTaxPercent(0);
    setNotes('');
    setCustomLines([]);
  };

  const loadInvoiceIntoBuilder = (inv: SavedInvoice) => {
    setEditingId(inv.id);
    setEditingNumber(inv.invoiceNumber);
    setSelectedPlatform(inv.platform || 'All');
    setClientName(inv.clientName);
    setIssuedDate(inv.issuedDate);
    setDueDate(inv.dueDate);
    setStatus(inv.status);
    setFeePercent(inv.feePercent);
    setTaxPercent(inv.taxPercent);
    setNotes(inv.notes || '');
    setCustomLines(inv.customLines.map((l) => ({ ...l })));
    setLoadedSessionIds(inv.sessionIds.length > 0 ? inv.sessionIds : null);
    setOnlyUnpaid(false);
    setTab('builder');
  };

  const addCustomLine = () => {
    setCustomLines((prev) => [
      ...prev,
      { id: makeId('ln'), description: '', quantity: 1, rateUsd: 0 },
    ]);
  };

  const updateCustomLine = (id: string, patch: Partial<InvoiceLineItem>) => {
    setCustomLines((prev) =>
      prev.map((line) => (line.id === id ? { ...line, ...patch } : line))
    );
  };

  const removeCustomLine = (id: string) => {
    setCustomLines((prev) => prev.filter((line) => line.id !== id));
  };

  const handleSave = () => {
    if (!hasContent) {
      onToast('Add at least one session or custom line item', 'warning');
      return;
    }
    const cleanLines = customLines
      .filter((l) => l.description.trim() || l.rateUsd > 0)
      .map((l) => ({
        ...l,
        description: l.description.trim() || 'Adjustment',
        quantity: Math.max(0, l.quantity),
        rateUsd: Math.max(0, l.rateUsd),
      }));

    const nowIso = new Date().toISOString();
    const isNew = !editingId;
    const saved: SavedInvoice = {
      id: editingId ?? makeId('inv'),
      invoiceNumber,
      clientName: resolvedClient,
      platform: selectedPlatform,
      issuedDate,
      dueDate,
      status,
      ...(status === 'paid' ? { paidAt: nowIso } : {}),
      sessionIds: filteredSessions.map((s) => s.id),
      customLines: cleanLines,
      subtotalUsd,
      feePercent: safeFee,
      taxPercent: safeTax,
      totalUsd,
      fxRateAtIssue: settings.usdToKes,
      notes: notes.trim(),
      updatedAt: nowIso,
    };
    onSaveInvoice(saved, isNew);
    if (isNew) {
      onUpdateSettings({ nextInvoiceSeq: settings.nextInvoiceSeq + 1 });
      setEditingId(saved.id);
      setEditingNumber(saved.invoiceNumber);
    }
  };

  const buildMarkdownSummary = () => {
    const lines = [
      `# Invoice ${invoiceNumber} (${INVOICE_STATUS_LABEL[status]})`,
      `Issued: ${formatReadableDate(issuedDate)} · Due: ${formatReadableDate(dueDate)}`,
      `From: ${settings.invoiceSenderName || 'Freelancer'}${
        settings.invoiceSenderEmail ? ` <${settings.invoiceSenderEmail}>` : ''
      }`,
      `To: ${resolvedClient}`,
      '',
      '## Line Items',
      ...filteredSessions.map((s) => {
        const d = new Date(s.endedAt).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        });
        const detail =
          s.payMode === 'per-task'
            ? `${s.taskCount} task${s.taskCount === 1 ? '' : 's'} @ ${formatUsd(s.rateUsd)}`
            : `${formatDurationCompact(s.activeSeconds)} @ ${formatUsd(s.rateUsd)}/hr`;
        return `- ${d} · ${s.platform} (${s.taskType}) — ${detail}${
          s.note ? ` · ${s.note}` : ''
        } : **${formatUsd(s.earnedUsd)}**`;
      }),
      ...customLines
        .filter((l) => l.description.trim() || l.rateUsd > 0)
        .map(
          (l) =>
            `- ${l.description.trim() || 'Item'} — ${l.quantity} @ ${formatUsd(
              l.rateUsd
            )} : **${formatUsd(l.quantity * l.rateUsd)}**`
        ),
      '',
      `Subtotal: ${formatUsd(subtotalUsd)}`,
      safeFee > 0 ? `Platform Fee (${safeFee}%): -${formatUsd(feeAmountUsd)}` : '',
      safeTax > 0 ? `Withholding / Tax (${safeTax}%): -${formatUsd(taxAmountUsd)}` : '',
      `Total Due (USD): **${formatUsd(totalUsd)}**`,
      `Estimated KES (@ ${settings.usdToKes.toFixed(2)}): **${formatKes(totalKes)}**`,
      notes.trim() ? `\nNotes:\n${notes.trim()}` : '',
      settings.invoicePaymentDetails
        ? `\nPayment Details:\n${settings.invoicePaymentDetails}`
        : '',
    ];
    return lines.filter((l) => l !== '').join('\n').trim();
  };

  const handleCopy = async () => {
    const ok = await copyToClipboard(buildMarkdownSummary());
    if (ok) {
      setCopied(true);
      onToast(`Copied summary for ${invoiceNumber}`, 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      onToast('Clipboard blocked — use Print / Save PDF instead', 'warning');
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
      aria-labelledby="invoice-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-xl print:max-w-none print:max-h-none print:border-0 print:shadow-none print:bg-white">
        <div className="kenya-hairline sticky top-0 z-10 h-[2px] w-full print:hidden" aria-hidden="true" />

        {/* Header + Tab Switch */}
        <div className="print:hidden border-b border-white/[0.08] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <h2 id="invoice-modal-title" className="text-base font-semibold text-[#F8FAFC]">
              Invoices & Summaries
            </h2>
            <div
              className="inline-flex rounded-lg border border-white/[0.09] bg-black/35 p-0.5"
              role="tablist"
              aria-label="Invoice sections"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'builder'}
                onClick={() => setTab('builder')}
                className={`btn-press rounded-md px-3 py-1 text-xs font-medium ${
                  tab === 'builder'
                    ? 'bg-white/[0.12] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Builder
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'history'}
                onClick={() => setTab('history')}
                className={`btn-press rounded-md px-3 py-1 text-xs font-medium ${
                  tab === 'history'
                    ? 'bg-white/[0.12] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                History ({invoices.length})
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {tab === 'builder' && editingId && (
              <button
                type="button"
                onClick={resetBuilder}
                className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs text-[#CBD5E1] hover:text-[#F8FAFC]"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                New Invoice
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice generator"
              className="p-1 rounded-md text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.06]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* History Tab */}
        {tab === 'history' && (
          <div className="print:hidden p-5">
            {sortedInvoices.length === 0 ? (
              <div className="rounded-xl glass-inset p-8 text-center text-sm text-[#94A3B8]">
                No saved invoices yet. Build an invoice and click{' '}
                <span className="font-medium text-[#F8FAFC]">Save Invoice</span> to track
                Draft, Sent, and Paid history.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.07] rounded-xl glass-panel overflow-hidden">
                {sortedInvoices.map((inv) => {
                  const overdue = inv.status !== 'paid' && inv.dueDate < todayKey;
                  const unpaidLinked = inv.sessionIds.some((sid) => {
                    const s = sessions.find((x) => x.id === sid);
                    return s && s.payoutStatus !== 'paid';
                  });
                  return (
                    <div
                      key={inv.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 hover:bg-white/[0.03]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                          <span className="font-mono font-semibold text-[#F8FAFC]">
                            {inv.invoiceNumber}
                          </span>
                          <span className="text-[#475569]">·</span>
                          <span className="font-medium text-[#CBD5E1] truncate">
                            {inv.clientName}
                          </span>
                          <span className="text-[#475569]">·</span>
                          <span className={`text-xs font-medium ${STATUS_STYLE[inv.status]}`}>
                            {INVOICE_STATUS_LABEL[inv.status]}
                          </span>
                          {overdue && (
                            <>
                              <span className="text-[#475569]">·</span>
                              <span className="text-xs font-medium text-[#FB7185]">
                                Overdue
                              </span>
                            </>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-[#64748B] font-mono tabular-nums">
                          Issued {inv.issuedDate} · Due {inv.dueDate} ·{' '}
                          {inv.sessionIds.length} session(s)
                          {inv.customLines.length > 0
                            ? ` + ${inv.customLines.length} custom`
                            : ''}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="text-right mr-1">
                          <div className="font-mono text-sm font-semibold text-[#34D399] tabular-nums">
                            {formatUsd(inv.totalUsd)}
                          </div>
                          <div className="font-mono text-[11px] text-[#64748B] tabular-nums">
                            {formatKes(inv.totalUsd * inv.fxRateAtIssue)}
                          </div>
                        </div>

                        <select
                          aria-label={`Status for ${inv.invoiceNumber}`}
                          value={inv.status}
                          onChange={(e) =>
                            onUpdateInvoiceStatus(
                              inv.id,
                              e.target.value as InvoiceStatus,
                              false
                            )
                          }
                          className={`h-8 rounded-md glass-inset px-2 text-xs font-medium ${STATUS_STYLE[inv.status]}`}
                        >
                          {INVOICE_STATUSES.map((st) => (
                            <option key={st} value={st} className="text-[#F8FAFC]">
                              {INVOICE_STATUS_LABEL[st]}
                            </option>
                          ))}
                        </select>

                        {inv.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateInvoiceStatus(inv.id, 'paid', unpaidLinked)
                            }
                            title={
                              unpaidLinked
                                ? 'Mark invoice Paid and mark linked sessions Paid'
                                : 'Mark invoice Paid'
                            }
                            className="btn-press inline-flex h-8 items-center gap-1 rounded-md border border-[#00A859]/45 bg-[#00A859]/15 px-2.5 text-[11px] font-medium text-[#34D399] hover:bg-[#00A859]/25"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            Mark Paid
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => loadInvoiceIntoBuilder(inv)}
                          aria-label={`Edit ${inv.invoiceNumber}`}
                          className="p-1.5 rounded-md text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.08]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteInvoice(inv.id)}
                          aria-label={`Delete ${inv.invoiceNumber}`}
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
          </div>
        )}

        {/* Builder Tab (always visible when printing) */}
        <div className={tab === 'history' ? 'hidden print:block' : 'block'}>
          {/* Controls (hidden when printing) */}
          <div className="print:hidden border-b border-white/[0.08] px-5 py-4 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Platform filter</span>
                <select
                  value={selectedPlatform}
                  onChange={(e) => {
                    setLoadedSessionIds(null);
                    setSelectedPlatform(e.target.value);
                  }}
                  className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
                >
                  <option value="All">All platforms</option>
                  {sessionPlatforms.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Bill to (client)</span>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder={resolvedClient}
                  className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Issued date</span>
                <input
                  type="date"
                  value={issuedDate}
                  onChange={(e) => setIssuedDate(e.target.value)}
                  className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Due date</span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Status</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
                  className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
                >
                  {INVOICE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {INVOICE_STATUS_LABEL[st]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Fee %</span>
                <input
                  type="number"
                  min="0"
                  max="99"
                  step="0.5"
                  value={feePercent}
                  onChange={(e) => setFeePercent(parseFloat(e.target.value) || 0)}
                  className="h-9 rounded-lg glass-inset px-2.5 font-mono text-xs text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Tax / WHT %</span>
                <input
                  type="number"
                  min="0"
                  max="80"
                  step="0.5"
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(parseFloat(e.target.value) || 0)}
                  className="h-9 rounded-lg glass-inset px-2.5 font-mono text-xs text-[#F8FAFC]"
                />
              </label>
              <label className="col-span-2 flex items-center gap-2 text-xs text-[#CBD5E1] h-9 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyUnpaid}
                  onChange={(e) => {
                    setLoadedSessionIds(null);
                    setOnlyUnpaid(e.target.checked);
                  }}
                  className="h-4 w-4 rounded accent-[#00A859]"
                />
                <span>Include unpaid sessions only</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Your name</span>
                <input
                  type="text"
                  value={settings.invoiceSenderName}
                  onChange={(e) =>
                    onUpdateSettings({ invoiceSenderName: e.target.value })
                  }
                  placeholder="Jane Doe"
                  className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Your email</span>
                <input
                  type="email"
                  value={settings.invoiceSenderEmail}
                  onChange={(e) =>
                    onUpdateSettings({ invoiceSenderEmail: e.target.value })
                  }
                  placeholder="you@example.com"
                  className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span>Payment details (M-PESA / Payoneer / Wise)</span>
                <input
                  type="text"
                  value={settings.invoicePaymentDetails}
                  onChange={(e) =>
                    onUpdateSettings({ invoicePaymentDetails: e.target.value })
                  }
                  className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
                />
              </label>
            </div>

            {/* Custom Line Items Editor */}
            <div className="pt-1 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#94A3B8]">
                  Custom line items (bonus, retainer, adjustments)
                </span>
                <button
                  type="button"
                  onClick={addCustomLine}
                  className="btn-press inline-flex items-center gap-1 rounded-md border border-white/[0.12] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#34D399] hover:bg-white/[0.09]"
                >
                  <Plus className="h-3 w-3" />
                  Add Line Item
                </button>
              </div>
              {customLines.map((line) => (
                <div key={line.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Description (e.g. Bonus / Retainer)"
                    value={line.description}
                    onChange={(e) =>
                      updateCustomLine(line.id, { description: e.target.value })
                    }
                    className="col-span-6 h-8 rounded-md glass-inset px-2.5 text-xs text-[#F8FAFC]"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    aria-label="Quantity"
                    value={line.quantity}
                    onChange={(e) =>
                      updateCustomLine(line.id, {
                        quantity: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="col-span-2 h-8 rounded-md glass-inset px-2 font-mono text-xs text-[#F8FAFC]"
                  />
                  <input
                    type="number"
                    min="0"
                    step="1"
                    aria-label="Unit rate USD"
                    placeholder="USD"
                    value={line.rateUsd}
                    onChange={(e) =>
                      updateCustomLine(line.id, {
                        rateUsd: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="col-span-3 h-8 rounded-md glass-inset px-2 font-mono text-xs text-[#F8FAFC]"
                  />
                  <button
                    type="button"
                    onClick={() => removeCustomLine(line.id)}
                    aria-label="Remove line item"
                    className="col-span-1 flex items-center justify-center p-1 text-[#64748B] hover:text-[#FB7185]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional invoice note (e.g. Net 14 terms, reference code)"
                className="h-8 w-full rounded-md glass-inset px-2.5 text-xs text-[#F8FAFC]"
              />
            </div>
          </div>

          {/* Crisp Printable Invoice Sheet */}
          <div className="p-5 sm:p-6">
            <div className="rounded-lg bg-[#F8FAFC] text-[#0F172A] p-6 sm:p-8 print:p-0">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
                <div>
                  <div className="text-xl font-bold tracking-tight text-[#0F172A]">
                    Invoice
                  </div>
                  <div className="mt-1 font-mono text-xs text-slate-500">
                    {invoiceNumber} · {INVOICE_STATUS_LABEL[status]} · Issued{' '}
                    {formatReadableDate(issuedDate)} · Due {formatReadableDate(dueDate)}
                  </div>
                </div>
                <div className="text-right text-xs text-slate-600">
                  <div className="font-semibold text-sm text-[#0F172A]">
                    {settings.invoiceSenderName || 'Freelance Contractor'}
                  </div>
                  {settings.invoiceSenderEmail && (
                    <div>{settings.invoiceSenderEmail}</div>
                  )}
                </div>
              </div>

              <div className="py-4 text-xs text-slate-600">
                <span className="font-medium text-slate-500">Bill to: </span>
                <span className="font-semibold text-[#0F172A]">{resolvedClient}</span>
              </div>

              {!hasContent ? (
                <div className="rounded border border-slate-200 p-6 text-center text-sm text-slate-500">
                  No matching sessions or custom items yet.
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-500">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 px-2">Description</th>
                      <th className="py-2 px-2 text-right">Qty / Time</th>
                      <th className="py-2 px-2 text-right">Rate</th>
                      <th className="py-2 pl-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredSessions.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 pr-3 whitespace-nowrap text-slate-600">
                          {new Date(s.endedAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </td>
                        <td className="py-2.5 px-2 text-[#0F172A]">
                          <div className="font-medium">
                            {s.platform} · {s.taskType}
                          </div>
                          {s.note && (
                            <div className="text-[11px] text-slate-500">{s.note}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {s.payMode === 'per-task'
                            ? `${s.taskCount} task${s.taskCount === 1 ? '' : 's'}`
                            : formatDurationCompact(s.activeSeconds)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatUsd(s.rateUsd)}
                          {s.payMode === 'hourly' ? '/h' : ''}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                          {formatUsd(s.earnedUsd)}
                        </td>
                      </tr>
                    ))}
                    {customLines
                      .filter((l) => l.description.trim() || l.rateUsd > 0)
                      .map((l) => (
                        <tr key={l.id}>
                          <td className="py-2.5 pr-3 whitespace-nowrap text-slate-500">
                            Custom
                          </td>
                          <td className="py-2.5 px-2 font-medium text-[#0F172A]">
                            {l.description.trim() || 'Item'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {l.quantity}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatUsd(l.rateUsd)}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                            {formatUsd(l.quantity * l.rateUsd)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}

              <div className="mt-5 border-t border-slate-200 pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="text-xs text-slate-600 max-w-sm space-y-2">
                  <div>
                    <div className="font-semibold text-[#0F172A]">Payment Details</div>
                    <div className="mt-0.5 whitespace-pre-wrap">
                      {settings.invoicePaymentDetails || '—'}
                    </div>
                  </div>
                  {notes.trim() && (
                    <div>
                      <div className="font-semibold text-[#0F172A]">Notes</div>
                      <div className="mt-0.5 whitespace-pre-wrap">{notes.trim()}</div>
                    </div>
                  )}
                </div>

                <div className="text-right text-xs space-y-1 min-w-[200px]">
                  <div className="flex justify-between gap-4 text-slate-500 font-mono tabular-nums">
                    <span>
                      Subtotal
                      {totalSeconds > 0 ? ` (${formatDurationCompact(totalSeconds)})` : ''}
                    </span>
                    <span>{formatUsd(subtotalUsd)}</span>
                  </div>
                  {safeFee > 0 && (
                    <div className="flex justify-between gap-4 text-slate-500 font-mono tabular-nums">
                      <span>Platform fee ({safeFee}%)</span>
                      <span>−{formatUsd(feeAmountUsd)}</span>
                    </div>
                  )}
                  {safeTax > 0 && (
                    <div className="flex justify-between gap-4 text-slate-500 font-mono tabular-nums">
                      <span>Tax / WHT ({safeTax}%)</span>
                      <span>−{formatUsd(taxAmountUsd)}</span>
                    </div>
                  )}
                  <div className="border-t border-slate-200 pt-2">
                    <div className="font-mono text-2xl font-bold text-[#008751] tabular-nums">
                      {formatUsd(totalUsd)}
                    </div>
                    <div className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                      ≈ {formatKes(totalKes)} (@ {settings.usdToKes.toFixed(2)} KES)
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="print:hidden mt-4 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={handleSave}
                disabled={!hasContent}
                className="btn-press inline-flex h-9 items-center gap-2 rounded-lg border border-[#00A859]/50 bg-[#00A859]/15 px-4 text-xs font-semibold text-[#34D399] hover:bg-[#00A859]/25 disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" />
                {editingId ? 'Update Invoice' : 'Save Invoice'}
              </button>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!hasContent}
                className="btn-press inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.12] disabled:opacity-40"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#34D399]" />
                    Copied Summary
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Markdown
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={!hasContent}
                className="btn-press inline-flex h-9 items-center gap-2 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981] disabled:opacity-40"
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

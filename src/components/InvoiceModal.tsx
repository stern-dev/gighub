import { useMemo, useState } from 'react';
import { Copy, Check, Printer, X } from 'lucide-react';
import type { AppSettings, SessionLog } from '../types';
import {
  formatDurationCompact,
  formatKes,
  formatUsd,
  usdToKes,
} from '../utils/format';
import { copyToClipboard } from '../utils/storage';

interface InvoiceModalProps {
  open: boolean;
  onClose: () => void;
  sessions: SessionLog[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onToast: (text: string, tone?: 'success' | 'warning' | 'info') => void;
}

export function InvoiceModal({
  open,
  onClose,
  sessions,
  settings,
  onUpdateSettings,
  onToast,
}: InvoiceModalProps) {
  const platforms = useMemo(
    () => Array.from(new Set(sessions.map((s) => s.platform))),
    [sessions]
  );

  const [selectedPlatform, setSelectedPlatform] = useState<string>('All');
  const [onlyUnpaid, setOnlyUnpaid] = useState(true);
  const [clientName, setClientName] = useState('');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const filtered = sessions
    .filter((s) =>
      selectedPlatform === 'All' ? true : s.platform === selectedPlatform
    )
    .filter((s) => (onlyUnpaid ? s.payoutStatus !== 'paid' : true))
    .sort((a, b) => new Date(a.endedAt).getTime() - new Date(b.endedAt).getTime());

  const subtotalUsd = filtered.reduce((acc, s) => acc + s.earnedUsd, 0);
  const totalSeconds = filtered.reduce((acc, s) => acc + s.activeSeconds, 0);
  const netKes = usdToKes(
    subtotalUsd,
    settings.usdToKes,
    settings.deductFees,
    settings.feePercent
  );
  const invoiceNumber = `GH-${settings.nextInvoiceSeq}`;
  const todayStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const resolvedClient =
    clientName.trim() ||
    (selectedPlatform !== 'All' ? selectedPlatform : 'Client / Platform');

  const buildMarkdownSummary = () => {
    const lines = [
      `# Invoice ${invoiceNumber}`,
      `Date: ${todayStr}`,
      `From: ${settings.invoiceSenderName || 'Freelancer'}${settings.invoiceSenderEmail ? ` <${settings.invoiceSenderEmail}>` : ''}`,
      `To: ${resolvedClient}`,
      '',
      '## Work Summary',
      ...filtered.map((s) => {
        const d = new Date(s.endedAt).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        });
        const detail =
          s.payMode === 'per-task'
            ? `${s.taskCount} task${s.taskCount === 1 ? '' : 's'} @ ${formatUsd(s.rateUsd)}`
            : `${formatDurationCompact(s.activeSeconds)} @ ${formatUsd(s.rateUsd)}/hr`;
        return `- ${d} · ${s.platform} (${s.taskType}) — ${detail}${s.note ? ` · ${s.note}` : ''} : **${formatUsd(s.earnedUsd)}**`;
      }),
      '',
      `Total Hours: ${formatDurationCompact(totalSeconds)}`,
      `Subtotal (USD): **${formatUsd(subtotalUsd)}**`,
      `Estimated ${settings.deductFees ? 'Net' : 'Gross'} KES (@ ${settings.usdToKes.toFixed(2)}): **${formatKes(netKes)}**`,
      '',
      settings.invoicePaymentDetails
        ? `Payment Details:\n${settings.invoicePaymentDetails}`
        : '',
    ];
    return lines.filter((l) => l !== undefined).join('\n').trim();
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
    onUpdateSettings({ nextInvoiceSeq: settings.nextInvoiceSeq + 1 });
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
      <div className="glass-panel-strong relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl print:max-w-none print:max-h-none print:border-0 print:shadow-none print:bg-white">
        <div className="kenya-hairline h-[2px] w-full print:hidden" aria-hidden="true" />

        {/* Controls (hidden when printing) */}
        <div className="print:hidden border-b border-white/[0.08] px-5 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="invoice-modal-title" className="text-base font-semibold text-[#F8FAFC]">
              Client Invoice & Work Summary
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice generator"
              className="p-1 rounded-md text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.06]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
              <span>Platform filter</span>
              <select
                value={selectedPlatform}
                onChange={(e) => setSelectedPlatform(e.target.value)}
                className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
              >
                <option value="All">All platforms</option>
                {platforms.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-[#94A3B8]">
              <span>Bill to (name)</span>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder={resolvedClient}
                className="h-9 rounded-lg glass-inset px-2.5 text-xs text-[#F8FAFC]"
              />
            </label>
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
            <label className="flex items-center gap-2 text-xs text-[#CBD5E1] pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyUnpaid}
                onChange={(e) => setOnlyUnpaid(e.target.checked)}
                className="h-4 w-4 rounded accent-[#00A859]"
              />
              <span>Unpaid only</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              <span>Payment details (M-PESA / Payoneer / PayPal)</span>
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
        </div>

        {/* Clean Crisp Printable Invoice Sheet */}
        <div className="p-5 sm:p-6">
          <div className="rounded-lg bg-[#F8FAFC] text-[#0F172A] p-6 sm:p-8 print:p-0">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <div className="text-xl font-bold tracking-tight text-[#0F172A]">
                  Invoice
                </div>
                <div className="mt-1 font-mono text-xs text-slate-500">
                  {invoiceNumber} · Issued {todayStr}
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

            {filtered.length === 0 ? (
              <div className="rounded border border-slate-200 p-6 text-center text-sm text-slate-500">
                No matching sessions for this filter.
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
                  {filtered.map((s) => (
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
                </tbody>
              </table>
            )}

            <div className="mt-5 border-t border-slate-200 pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="text-xs text-slate-600 max-w-sm">
                <div className="font-semibold text-[#0F172A]">Payment Details</div>
                <div className="mt-1 whitespace-pre-wrap">
                  {settings.invoicePaymentDetails || '—'}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">
                  Total ({formatDurationCompact(totalSeconds)})
                </div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-[#008751] tabular-nums">
                  {formatUsd(subtotalUsd)}
                </div>
                <div className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                  ≈ {formatKes(netKes)} (@ {settings.usdToKes.toFixed(2)} KES)
                </div>
              </div>
            </div>
          </div>

          <div className="print:hidden mt-4 flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              disabled={filtered.length === 0}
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
                  Copy Markdown Summary
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={filtered.length === 0}
              className="btn-press inline-flex h-9 items-center gap-2 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981] disabled:opacity-40"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

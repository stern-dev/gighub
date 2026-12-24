import { useEffect, useMemo, useState } from 'react';
import { Copy, X } from 'lucide-react';
import type { SnippetItem } from '../types';
import { extractSnippetPlaceholders } from '../utils/format';

interface SnippetFillModalProps {
  snippet: SnippetItem | null;
  onClose: () => void;
  onCopyText: (snippet: SnippetItem, resolvedText: string) => void;
}

export function SnippetFillModal({
  snippet,
  onClose,
  onCopyText,
}: SnippetFillModalProps) {
  const placeholders = useMemo(
    () => (snippet ? extractSnippetPlaceholders(snippet.content) : []),
    [snippet]
  );
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!snippet) return;
    const init: Record<string, string> = {};
    for (const key of placeholders) {
      init[key] = '';
    }
    setValues(init);
  }, [snippet, placeholders]);

  if (!snippet) return null;

  const resolvedContent = placeholders.reduce((acc, token) => {
    const replacement = values[token]?.trim();
    if (!replacement) return acc;
    return acc.split(`[${token}]`).join(replacement);
  }, snippet.content);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCopyText(snippet, resolvedContent);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="snippet-fill-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="glass-panel-strong modal-enter relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl"
      >
        <div className="kenya-hairline sticky top-0 z-10 h-[2px] w-full" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <h2 id="snippet-fill-title" className="text-base font-semibold text-[#F8FAFC] truncate">
              Fill template: {snippet.title}
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Fill any placeholders below, or leave blank to keep the bracket text.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close template form"
            className="p-1 rounded-md text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {placeholders.map((token, idx) => (
              <label key={token} className="flex flex-col gap-1 text-xs text-[#94A3B8]">
                <span className="truncate">{token}</span>
                <input
                  type="text"
                  autoFocus={idx === 0}
                  value={values[token] ?? ''}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [token]: e.target.value }))
                  }
                  placeholder={`[${token}]`}
                  className="h-9 rounded-lg glass-inset px-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B]"
                />
              </label>
            ))}
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#64748B]">Live preview</span>
            <pre className="whitespace-pre-wrap break-words rounded-lg border border-white/[0.07] bg-black/45 p-3 font-mono text-[11px] leading-relaxed text-[#CBD5E1] max-h-40 overflow-y-auto">
              {resolvedContent}
            </pre>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onCopyText(snippet, snippet.content);
                onClose();
              }}
              className="btn-press h-9 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-xs text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-white/[0.09]"
            >
              Copy Raw Template
            </button>
            <button
              type="submit"
              className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981]"
            >
              <Copy className="h-3.5 w-3.5" />
              Fill & Copy
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

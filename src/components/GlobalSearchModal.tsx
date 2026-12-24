import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  CheckSquare,
  ClipboardCopy,
  ListOrdered,
  Receipt,
  Search,
  X,
} from 'lucide-react';
import type {
  ExpenseItem,
  PlatformItem,
  SessionLog,
  SkillItem,
  SnippetItem,
  ViewId,
} from '../types';
import { formatKes, formatShortDate, formatUsd } from '../utils/format';

interface SearchResult {
  id: string;
  kind: 'snippet' | 'log' | 'platform' | 'skill' | 'expense';
  title: string;
  subtitle: string;
  meta: string;
  action: () => void;
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  sessions: SessionLog[];
  snippets: SnippetItem[];
  platforms: PlatformItem[];
  skills: SkillItem[];
  expenses: ExpenseItem[];
  onNavigate: (view: ViewId) => void;
  onCopySnippet: (snippet: SnippetItem) => void;
  onEditSession: (session: SessionLog) => void;
}

export function GlobalSearchModal({
  open,
  onClose,
  sessions,
  snippets,
  platforms,
  skills,
  expenses,
  onNavigate,
  onCopySnippet,
  onEditSession,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    const out: SearchResult[] = [];

    for (const sn of snippets) {
      if (
        !q ||
        sn.title.toLowerCase().includes(q) ||
        sn.category.toLowerCase().includes(q) ||
        sn.content.toLowerCase().includes(q) ||
        sn.tags.some((t) => t.toLowerCase().includes(q))
      ) {
        out.push({
          id: `sn_${sn.id}`,
          kind: 'snippet',
          title: sn.title,
          subtitle: `${sn.category}${sn.tags.length ? ` · ${sn.tags.join(', ')}` : ''}`,
          meta: 'Copy',
          action: () => {
            onCopySnippet(sn);
            onClose();
          },
        });
      }
    }

    for (const p of platforms) {
      if (
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.status.toLowerCase().includes(q) ||
        p.payoutSchedule.toLowerCase().includes(q) ||
        p.notes.toLowerCase().includes(q)
      ) {
        out.push({
          id: `pl_${p.id}`,
          kind: 'platform',
          title: p.name,
          subtitle: `${p.status} · ${p.payoutSchedule || 'No schedule'}`,
          meta: `${formatUsd(p.defaultRateUsd, false)}/h`,
          action: () => {
            onNavigate('platforms');
            onClose();
          },
        });
      }
    }

    for (const s of sessions) {
      if (
        !q ||
        s.platform.toLowerCase().includes(q) ||
        s.taskType.toLowerCase().includes(q) ||
        s.note.toLowerCase().includes(q) ||
        s.payoutStatus.toLowerCase().includes(q)
      ) {
        out.push({
          id: `lg_${s.id}`,
          kind: 'log',
          title: `${s.platform} · ${s.taskType}`,
          subtitle: `${formatShortDate(s.endedAt)}${s.note ? ` — ${s.note}` : ''}`,
          meta: formatUsd(s.earnedUsd),
          action: () => {
            onEditSession(s);
            onClose();
          },
        });
      }
    }

    for (const sk of skills) {
      if (
        !q ||
        sk.title.toLowerCase().includes(q) ||
        sk.track.toLowerCase().includes(q) ||
        sk.notes.toLowerCase().includes(q)
      ) {
        out.push({
          id: `sk_${sk.id}`,
          kind: 'skill',
          title: sk.title,
          subtitle: `${sk.track} · ${sk.completed ? 'Completed' : sk.priority}`,
          meta: 'Skills',
          action: () => {
            onNavigate('skills');
            onClose();
          },
        });
      }
    }

    for (const ex of expenses) {
      if (
        !q ||
        ex.title.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q) ||
        ex.note.toLowerCase().includes(q)
      ) {
        out.push({
          id: `ex_${ex.id}`,
          kind: 'expense',
          title: ex.title,
          subtitle: `${ex.category} · ${ex.date}`,
          meta: `−${formatKes(ex.amountKes)}`,
          action: () => {
            onNavigate('logs');
            onClose();
          },
        });
      }
    }

    return out.slice(0, 24);
  }, [
    query,
    snippets,
    platforms,
    sessions,
    skills,
    expenses,
    onCopySnippet,
    onNavigate,
    onEditSession,
    onClose,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const iconFor = (kind: SearchResult['kind']) => {
    switch (kind) {
      case 'snippet':
        return <ClipboardCopy className="h-3.5 w-3.5 text-[#34D399]" />;
      case 'platform':
        return <Briefcase className="h-3.5 w-3.5 text-[#60A5FA]" />;
      case 'log':
        return <ListOrdered className="h-3.5 w-3.5 text-[#CBD5E1]" />;
      case 'skill':
        return <CheckSquare className="h-3.5 w-3.5 text-[#F59E0B]" />;
      case 'expense':
        return <Receipt className="h-3.5 w-3.5 text-[#FB7185]" />;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) =>
        results.length ? (i - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      results[activeIndex].action();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 pt-[12vh] p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong modal-enter w-full max-w-xl overflow-hidden rounded-xl shadow-2xl">
        <div className="kenya-hairline h-[2px] w-full" aria-hidden="true" />
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4 w-4 text-[#64748B] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search logs, snippets, platforms, skills, expenses..."
            className="flex-1 bg-transparent text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 text-[#64748B] hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto divide-y divide-white/[0.05]">
          {results.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B]">
              No matching records found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((r, idx) => (
              <button
                key={r.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={r.action}
                className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                  idx === activeIndex ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="shrink-0">{iconFor(r.kind)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[#F8FAFC] truncate">
                      {r.title}
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate">
                      {r.subtitle}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums shrink-0">
                  {r.meta}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.07] bg-white/[0.02] px-4 py-2 text-[10px] text-[#64748B]">
          <span>↑↓ navigate · Enter select · Esc close</span>
          <span>Ctrl / Cmd + K</span>
        </div>
      </div>
    </div>
  );
}

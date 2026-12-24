import { useState, type RefObject } from 'react';
import {
  Copy,
  Check,
  Plus,
  Search,
  Pencil,
  Trash2,
  Pin,
  Sparkles,
  X,
} from 'lucide-react';
import {
  SNIPPET_CATEGORIES,
  type SnippetCategory,
  type SnippetItem,
} from '../types';
import { extractSnippetPlaceholders, makeId } from '../utils/format';

interface QuickSnippetsTrayProps {
  snippets: SnippetItem[];
  onCopy: (snippet: SnippetItem) => void;
  onOpenAll: () => void;
}

export function QuickSnippetsTray({
  snippets,
  onCopy,
  onOpenAll,
}: QuickSnippetsTrayProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const featured = [...snippets]
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.copyCount - a.copyCount;
    })
    .slice(0, 4);

  const handleCopy = (item: SnippetItem) => {
    onCopy(item);
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId((c) => (c === item.id ? null : c)), 1500);
  };

  return (
    <section
      aria-label="Quick copy snippets"
      className="glass-panel rounded-xl flex flex-col"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 border-b border-white/[0.08]">
        <h2 className="text-base font-semibold text-[#F1F5F9]">Quick Snippets</h2>
        <button
          type="button"
          onClick={onOpenAll}
          className="text-xs font-medium text-[#34D399] hover:text-[#6EE7B7] whitespace-nowrap shrink-0"
        >
          Manage all ({snippets.length})
        </button>
      </div>

      {featured.length === 0 ? (
        <div className="p-5 text-sm text-[#64748B]">
          No snippets saved yet. Add cover letters or AI rubrics in Snippets.
        </div>
      ) : (
        <div className="divide-y divide-white/[0.07]">
          {featured.map((item) => {
            const isCopied = copiedId === item.id;
            const hasFields = extractSnippetPlaceholders(item.content).length > 0;
            return (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5 hover:bg-white/[0.04] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-medium text-[#F1F5F9] truncate">
                    <span className="truncate">{item.title}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-[#64748B] truncate">
                    <span>{item.category}</span>
                    {hasFields && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#34D399]/85">Template</span>
                      </>
                    )}
                    {item.tags.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{item.tags.join(', ')}</span>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(item)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    isCopied
                      ? 'border-[#00A859]/50 bg-[#00A859]/18 text-[#34D399]'
                      : 'border-white/[0.12] bg-white/[0.05] text-[#F8FAFC] hover:bg-white/[0.1]'
                  }`}
                >
                  {isCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      {hasFields ? 'Fill' : 'Copy'}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface SnippetsViewProps {
  snippets: SnippetItem[];
  searchInputRef?: RefObject<HTMLInputElement | null>;
  onCopy: (snippet: SnippetItem) => void;
  onAdd: (snippet: SnippetItem) => void;
  onUpdate: (snippet: SnippetItem) => void;
  onDelete: (id: string) => void;
  onDraftWithAI?: (snippetId?: string) => void;
}

export function SnippetsView({
  snippets,
  searchInputRef,
  onCopy,
  onAdd,
  onUpdate,
  onDelete,
  onDraftWithAI,
}: SnippetsViewProps) {
  const [category, setCategory] = useState<'All' | SnippetCategory>('All');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [formCategory, setFormCategory] =
    useState<SnippetCategory>('AI Rubrics');
  const [tagsInput, setTagsInput] = useState('');
  const [content, setContent] = useState('');
  const [pinned, setPinned] = useState(false);

  const openNew = () => {
    setEditingId(null);
    setTitle('');
    setFormCategory(category === 'All' ? 'AI Rubrics' : category);
    setTagsInput('');
    setContent('');
    setPinned(false);
    setEditorOpen(true);
  };

  const openEdit = (item: SnippetItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setFormCategory(item.category);
    setTagsInput(item.tags.join(', '));
    setContent(item.content);
    setPinned(Boolean(item.pinned));
    setEditorOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const now = new Date().toISOString();

    if (editingId) {
      const prev = snippets.find((s) => s.id === editingId);
      if (prev) {
        onUpdate({
          ...prev,
          title: title.trim(),
          category: formCategory,
          tags,
          content: content.trim(),
          pinned,
          updatedAt: now,
        });
      }
    } else {
      onAdd({
        id: makeId('snip'),
        title: title.trim(),
        category: formCategory,
        tags,
        content: content.trim(),
        pinned,
        copyCount: 0,
        updatedAt: now,
      });
    }
    setEditorOpen(false);
  };

  const handleCopy = (item: SnippetItem) => {
    onCopy(item);
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId((c) => (c === item.id ? null : c)), 1500);
  };

  const q = query.trim().toLowerCase();
  const filtered = snippets
    .filter((s) => (category === 'All' ? true : s.category === category))
    .filter((s) => {
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.content.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.copyCount - a.copyCount;
    });

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#F1F5F9]">
            Snippets & Prompt Clipboard
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            One-click templates, cover letters, and evaluation rubrics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onDraftWithAI && (
            <button
              type="button"
              onClick={() => onDraftWithAI()}
              className="btn-press inline-flex h-10 items-center gap-2 rounded-lg border border-[#00A859]/45 bg-[#00A859]/12 px-3.5 text-sm font-medium text-[#34D399] hover:bg-[#00A859]/22 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Draft with AI
            </button>
          )}
          <button
            type="button"
            onClick={openNew}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#00A859] px-4 text-sm font-semibold text-[#F8FAFC] hover:bg-[#10B981] shadow-[0_6px_20px_-8px_rgba(0,168,89,0.55)] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Snippet
          </button>
        </div>
      </div>

      {/* Inline Add/Edit Form */}
      {editorOpen && (
        <form
          onSubmit={handleSave}
          className="glass-panel-strong rounded-xl p-4 sm:p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#F1F5F9]">
              {editingId ? 'Edit Snippet' : 'Add Snippet'}
            </h2>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="p-1 text-[#64748B] hover:text-[#F1F5F9]"
              aria-label="Close editor"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. RLHF Reasoning Justification"
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F1F5F9] placeholder:text-[#475569]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Category</span>
              <select
                value={formCategory}
                onChange={(e) =>
                  setFormCategory(e.target.value as SnippetCategory)
                }
                className="h-10 rounded-lg glass-inset px-2.5 text-sm text-[#F1F5F9]"
              >
                {SNIPPET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
            <span>Tags (comma-separated)</span>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="e.g. rlhf, upwork, coding"
              className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F1F5F9] placeholder:text-[#475569]"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
            <span>Snippet text</span>
            <textarea
              required
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write or paste reusable text..."
              className="rounded-lg glass-inset p-3 font-mono text-[13px] leading-relaxed text-[#F1F5F9] placeholder:text-[#475569]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[#94A3B8] cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="h-4 w-4 rounded border-[#313C4A] bg-[#0E1217] accent-[#10B981]"
              />
              <span>Pin to Overview Quick Snippets</span>
            </label>
            <div className="flex items-center gap-2">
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
                {editingId ? 'Save Changes' : 'Save Snippet'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Category Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles, tags, or text (/)"
            className="h-10 w-full rounded-lg glass-inset pl-9 pr-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
          />
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
          {(['All', ...SNIPPET_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                category === cat
                  ? 'bg-white/[0.12] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#171D24]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Snippets List */}
      {filtered.length === 0 ? (
        <div className="glass-panel rounded-xl p-8 text-center">
          <p className="text-sm text-[#94A3B8]">
            No snippets match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('All');
              setQuery('');
              openNew();
            }}
            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#313C4A] bg-[#171D24] px-3.5 text-xs font-medium text-[#F1F5F9] hover:bg-[#1F2731]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add a snippet
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const isCopied = copiedId === item.id;
            return (
              <article
                key={item.id}
                className="glass-panel rounded-xl p-4 sm:p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#F1F5F9] truncate">
                      {item.title}
                    </h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                      <span>{item.category}</span>
                      {item.tags.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.tags.join(', ')}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.copyCount} {item.copyCount === 1 ? 'copy' : 'copies'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onDraftWithAI && (
                      <button
                        type="button"
                        onClick={() => onDraftWithAI(item.id)}
                        aria-label={`Adapt "${item.title}" with AI`}
                        title="Adapt this snippet with AI"
                        className="p-1.5 rounded-md text-[#64748B] hover:text-[#34D399] hover:bg-[#00A859]/12 transition-colors"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({ ...item, pinned: !item.pinned })
                      }
                      aria-label={item.pinned ? 'Unpin snippet' : 'Pin snippet'}
                      title={item.pinned ? 'Unpin from Overview' : 'Pin to Overview'}
                      className={`p-1.5 rounded-md transition-colors ${
                        item.pinned
                          ? 'text-[#34D399] bg-[#10B981]/10'
                          : 'text-[#64748B] hover:text-[#F1F5F9] hover:bg-[#171D24]'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label={`Edit ${item.title}`}
                      className="p-1.5 rounded-md text-[#64748B] hover:text-[#F1F5F9] hover:bg-[#171D24]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="p-1.5 rounded-md text-[#64748B] hover:text-[#FB7185] hover:bg-[#F43F5E]/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <pre className="flex-1 overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-black/45 border border-white/[0.06] p-3 font-mono text-[12px] leading-relaxed text-[#CBD5E1] max-h-48 overflow-y-auto">
                  {item.content}
                </pre>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      isCopied
                        ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#34D399]'
                        : 'border-white/[0.12] bg-white/[0.05] text-[#F8FAFC] hover:bg-white/[0.1]'
                    }`}
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        {extractSnippetPlaceholders(item.content).length > 0
                          ? 'Fill & Copy'
                          : 'Copy to Clipboard'}
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

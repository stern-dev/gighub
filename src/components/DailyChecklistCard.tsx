import { useState } from 'react';
import { Check, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { ChecklistItem } from '../types';
import { localDateKey, makeId } from '../utils/format';

interface DailyChecklistCardProps {
  items: ChecklistItem[];
  onToggle: (id: string) => void;
  onAdd: (item: ChecklistItem) => void;
  onDelete: (id: string) => void;
  onOpenWrap: () => void;
}

export function DailyChecklistCard({
  items,
  onToggle,
  onAdd,
  onDelete,
  onOpenWrap,
}: DailyChecklistCardProps) {
  const [draft, setDraft] = useState('');
  const todayKey = localDateKey();

  // Keep checklist agile: show today's items plus any carried-over unchecked items
  const visible = items.filter((item) => item.dateKey === todayKey || !item.done);
  const doneCount = visible.filter((i) => i.done).length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onAdd({
      id: makeId('chk'),
      text,
      done: false,
      dateKey: todayKey,
      updatedAt: new Date().toISOString(),
    });
    setDraft('');
  };

  return (
    <section
      aria-label="Daily shift checklist"
      className="glass-panel rounded-xl flex flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-4 py-3 sm:px-5 border-b border-white/[0.08]">
        <div>
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Shift Checklist
          </h2>
          <p className="text-[11px] font-mono text-[#64748B] tabular-nums">
            {doneCount} / {visible.length} done today
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenWrap}
          className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#00A859]/40 bg-[#00A859]/12 px-2.5 text-xs font-medium text-[#34D399] hover:bg-[#00A859]/22 whitespace-nowrap shrink-0"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          EOD Wrap
        </button>
      </div>

      <div className="divide-y divide-white/[0.06]">
        {visible.length === 0 ? (
          <p className="px-4 py-4 text-xs text-[#64748B]">
            Add a few goals for today&apos;s shift below.
          </p>
        ) : (
          visible.map((item) => (
            <div
              key={item.id}
              className="group flex items-center gap-2.5 px-4 py-2.5 sm:px-5 hover:bg-white/[0.03]"
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={item.done}
                onClick={() => onToggle(item.id)}
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                  item.done
                    ? 'border-[#00A859] bg-[#00A859] text-[#04110B]'
                    : 'border-white/25 bg-black/30 hover:border-[#34D399]'
                }`}
              >
                {item.done && <Check className="h-3 w-3 stroke-[3]" />}
              </button>
              <span
                className={`flex-1 text-xs leading-snug ${
                  item.done ? 'line-through text-[#64748B]' : 'text-[#E2E8F0]'
                }`}
              >
                {item.text}
              </span>
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                aria-label={`Delete task ${item.text}`}
                className="opacity-60 sm:opacity-0 group-hover:opacity-100 p-1 rounded text-[#64748B] hover:text-[#FB7185]"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={handleAdd}
        className="flex items-center gap-2 border-t border-white/[0.07] bg-white/[0.015] px-4 py-2.5 sm:px-5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add shift task..."
          className="h-8 flex-1 rounded-md glass-inset px-2.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B]"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="btn-press inline-flex h-8 items-center gap-1 rounded-md border border-white/[0.12] bg-white/[0.05] px-2.5 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.1] disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </form>
    </section>
  );
}

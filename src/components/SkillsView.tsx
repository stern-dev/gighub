import { useState } from 'react';
import {
  Check,
  Pencil,
  Plus,
  Trash2,
  ExternalLink,
  X,
} from 'lucide-react';
import {
  SKILL_TRACKS,
  type SkillItem,
  type SkillPriority,
  type SkillTrack,
} from '../types';
import { getTargetDateCue, makeId, sanitizeUrl } from '../utils/format';

interface SkillsViewProps {
  skills: SkillItem[];
  onToggle: (id: string) => void;
  onAdd: (item: SkillItem) => void;
  onUpdate: (item: SkillItem) => void;
  onDelete: (id: string) => void;
}

const PRIORITY_TEXT: Record<SkillPriority, string> = {
  High: 'text-[#F59E0B]',
  Medium: 'text-[#94A3B8]',
  Low: 'text-[#64748B]',
};

export function SkillsView({
  skills,
  onToggle,
  onAdd,
  onUpdate,
  onDelete,
}: SkillsViewProps) {
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [track, setTrack] = useState<SkillTrack>('AI Evaluation & Prompting');
  const [priority, setPriority] = useState<SkillPriority>('Medium');
  const [targetDate, setTargetDate] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [notes, setNotes] = useState('');

  const totalCount = skills.length;
  const doneCount = skills.filter((s) => s.completed).length;
  const overallPct =
    totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const openNew = () => {
    setEditingId(null);
    setTitle('');
    setTrack('AI Evaluation & Prompting');
    setPriority('Medium');
    setTargetDate('');
    setResourceUrl('');
    setNotes('');
    setEditorOpen(true);
  };

  const openEdit = (item: SkillItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setTrack(item.track);
    setPriority(item.priority);
    setTargetDate(item.targetDate || '');
    setResourceUrl(item.resourceUrl || '');
    setNotes(item.notes || '');
    setEditorOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const nowIso = new Date().toISOString();
    if (editingId) {
      const existing = skills.find((s) => s.id === editingId);
      if (existing) {
        onUpdate({
          ...existing,
          title: title.trim(),
          track,
          priority,
          targetDate: targetDate || undefined,
          resourceUrl: sanitizeUrl(resourceUrl) || undefined,
          notes: notes.trim(),
          updatedAt: nowIso,
        });
      }
    } else {
      onAdd({
        id: makeId('sk'),
        title: title.trim(),
        track,
        priority,
        completed: false,
        targetDate: targetDate || undefined,
        resourceUrl: sanitizeUrl(resourceUrl) || undefined,
        notes: notes.trim(),
        updatedAt: nowIso,
      });
    }
    setEditingId(null);
    setTitle('');
    setTargetDate('');
    setResourceUrl('');
    setNotes('');
    setEditorOpen(false);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#F1F5F9]">
            Skill & Certification Roadmap
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            Track assessments, technical drills, and portfolio milestones.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (editorOpen && !editingId ? setEditorOpen(false) : openNew())}
          className="btn-press inline-flex h-10 items-center gap-2 rounded-lg bg-[#00A859] px-4 text-sm font-semibold text-[#F8FAFC] hover:bg-[#10B981] shadow-[0_6px_20px_-8px_rgba(0,168,89,0.55)] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Milestone
        </button>
      </div>

      {/* Overall Progress Bar + Filter */}
      <section className="glass-panel rounded-xl p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-[#F1F5F9]">Overall Progress</span>
          <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
            {doneCount} / {totalCount} completed · {overallPct}%
          </span>
        </div>
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]"
          role="progressbar"
          aria-valuenow={overallPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Overall skill roadmap progress"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#00A859] to-[#34D399] origin-left transition-transform duration-200"
            style={{ transform: `scaleX(${overallPct / 100})` }}
          />
        </div>
        <div className="flex items-center gap-1 pt-1">
          {(
            [
              { id: 'all', label: 'All items' },
              { id: 'open', label: 'Remaining' },
              { id: 'done', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                filter === tab.id
                  ? 'bg-white/[0.12] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#171D24]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Add Form */}
      {editorOpen && (
        <form
          onSubmit={handleSave}
          className="glass-panel-strong rounded-xl p-4 sm:p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F1F5F9]">
              {editingId ? 'Edit Milestone' : 'New Skill or Certification Milestone'}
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
            <label className="sm:col-span-2 flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Milestone title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Complete AWS Cloud Practitioner exam"
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F1F5F9]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Track</span>
              <select
                value={track}
                onChange={(e) => setTrack(e.target.value as SkillTrack)}
                className="h-10 rounded-lg glass-inset px-2.5 text-sm text-[#F1F5F9]"
              >
                {SKILL_TRACKS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Priority</span>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as SkillPriority)}
                className="h-10 rounded-lg glass-inset px-2.5 text-sm text-[#F1F5F9]"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Target date</span>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F1F5F9]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Resource link (optional)</span>
              <input
                type="text"
                value={resourceUrl}
                onChange={(e) => setResourceUrl(e.target.value)}
                placeholder="https://..."
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F1F5F9]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[#94A3B8]">
              <span>Notes</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Study plan or key takeaway"
                className="h-10 rounded-lg glass-inset px-3 text-sm text-[#F1F5F9]"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="h-9 rounded-lg px-3.5 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-press h-9 rounded-lg bg-[#00A859] px-4 text-xs font-semibold text-[#F8FAFC] hover:bg-[#10B981]"
            >
              {editingId ? 'Update Milestone' : 'Save Milestone'}
            </button>
          </div>
        </form>
      )}

      {/* Track Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {SKILL_TRACKS.map((trackName) => {
          const allInTrack = skills.filter((s) => s.track === trackName);
          const doneInTrack = allInTrack.filter((s) => s.completed).length;
          const pct =
            allInTrack.length > 0
              ? Math.round((doneInTrack / allInTrack.length) * 100)
              : 0;

          const visible = allInTrack.filter((s) => {
            if (filter === 'open') return !s.completed;
            if (filter === 'done') return s.completed;
            return true;
          });

          if (visible.length === 0 && filter !== 'all') return null;

          return (
            <section
              key={trackName}
              className="glass-panel rounded-xl flex flex-col overflow-hidden"
            >
              <div className="px-4 py-3.5 sm:px-5 border-b border-white/[0.08]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#F1F5F9]">
                    {trackName}
                  </h2>
                  <span className="font-mono text-xs text-[#94A3B8] tabular-nums whitespace-nowrap shrink-0">
                    {doneInTrack}/{allInTrack.length} · {pct}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#00A859] to-[#34D399] origin-left transition-transform duration-200"
                    style={{
                      transform: `scaleX(${pct / 100})`,
                    }}
                  />
                </div>
              </div>

              {visible.length === 0 ? (
                <div className="p-5 text-xs text-[#64748B]">
                  No milestones in this track yet.
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.07]">
                  {visible.map((item) => {
                    const cue = !item.completed
                      ? getTargetDateCue(item.targetDate)
                      : null;
                    return (
                      <li
                        key={item.id}
                        className="flex items-start gap-3 px-4 py-3 sm:px-5 hover:bg-white/[0.04] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onToggle(item.id)}
                          role="checkbox"
                          aria-checked={item.completed}
                          aria-label={`Mark "${item.title}" as ${
                            item.completed ? 'incomplete' : 'completed'
                          }`}
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                            item.completed
                              ? 'border-[#10B981] bg-gradient-to-r from-[#00A859] to-[#34D399] text-[#052E16]'
                              : 'border-[#3B4756] bg-[#0E1217] hover:border-[#10B981]'
                          }`}
                        >
                          {item.completed && (
                            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-sm leading-snug ${
                              item.completed
                                ? 'text-[#64748B] line-through'
                                : 'text-[#F1F5F9]'
                            }`}
                          >
                            {item.title}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                            <span className={PRIORITY_TEXT[item.priority]}>
                              {item.priority} priority
                            </span>
                            {item.targetDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-mono tabular-nums ${
                                    cue?.tone === 'overdue'
                                      ? 'text-[#FB7185] font-medium'
                                      : cue?.tone === 'soon'
                                      ? 'text-[#F59E0B] font-medium'
                                      : ''
                                  }`}
                                >
                                  {cue ? cue.label : `Target ${item.targetDate}`}
                                </span>
                              </>
                            )}
                            {item.notes && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{item.notes}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          {item.resourceUrl && (
                            <a
                              href={item.resourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open resource for ${item.title}`}
                              className="p-1.5 text-[#64748B] hover:text-[#F1F5F9]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            aria-label={`Edit ${item.title}`}
                            className="p-1.5 text-[#64748B] hover:text-[#F8FAFC]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(item.id)}
                            aria-label={`Delete ${item.title}`}
                            className="p-1.5 text-[#64748B] hover:text-[#FB7185]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

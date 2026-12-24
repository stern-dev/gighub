import type { SessionLog } from '../types';

export function formatUsd(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatKes(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-KE', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
  return `KES ${formatted}`;
}

export function usdToKes(
  usd: number,
  rate: number,
  deductFees: boolean,
  feePercent: number
): number {
  const gross = usd * rate;
  if (!deductFees) return gross;
  const clampedFee = Math.max(0, Math.min(99, feePercent));
  return gross * (1 - clampedFee / 100);
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 60) return `${safe}s`;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const now = new Date();
  if (isSameDay(d, now)) {
    return `Today, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, yesterday)) {
    return `Yesterday, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Start of current Monday–Sunday week in local time */
export function getStartOfWeek(ref: Date = new Date()): Date {
  const d = new Date(ref);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function getStartOfMonth(ref: Date = new Date()): Date {
  const d = new Date(ref.getFullYear(), ref.getMonth(), 1);
  d.setHours(0, 0, 0, 0);
  return d;
}

export interface PeriodMetrics {
  usd: number;
  activeSeconds: number;
  idleSeconds: number;
  hours: number;
  count: number;
  effectiveHourlyUsd: number;
}

export function summarizeSessions(sessions: SessionLog[]): PeriodMetrics {
  let usd = 0;
  let activeSeconds = 0;
  let idleSeconds = 0;
  for (const s of sessions) {
    usd += s.earnedUsd;
    activeSeconds += s.activeSeconds;
    idleSeconds += s.idleSeconds;
  }
  const hours = activeSeconds / 3600;
  const effectiveHourlyUsd = hours > 0 ? usd / hours : 0;
  return {
    usd,
    activeSeconds,
    idleSeconds,
    hours,
    count: sessions.length,
    effectiveHourlyUsd,
  };
}

export function computeTodayWeekMonth(sessions: SessionLog[]) {
  const now = new Date();
  const weekStart = getStartOfWeek(now);
  const monthStart = getStartOfMonth(now);

  const todayList: SessionLog[] = [];
  const weekList: SessionLog[] = [];
  const monthList: SessionLog[] = [];

  for (const s of sessions) {
    const d = new Date(s.endedAt);
    if (Number.isNaN(d.getTime())) continue;
    if (isSameDay(d, now)) todayList.push(s);
    if (d >= weekStart) weekList.push(s);
    if (d >= monthStart) monthList.push(s);
  }

  return {
    today: summarizeSessions(todayList),
    week: summarizeSessions(weekList),
    month: summarizeSessions(monthList),
  };
}

export function makeId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function sanitizeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function localDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeExpectedPayoutDate(endedAtIso: string, holdDays?: number): string {
  if (!holdDays || holdDays <= 0) return '';
  const d = new Date(endedAtIso);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + holdDays);
  const now = new Date();
  if (d <= now) return 'Due now';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Extracts unique [Placeholder] tokens in order of appearance, skipping overly long prose */
export function extractSnippetPlaceholders(content: string): string[] {
  const matches = content.match(/\[([^\]\n]{1,42})\]/g) ?? [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const m of matches) {
    const inner = m.slice(1, -1).trim();
    if (!inner || seen.has(inner)) continue;
    seen.add(inner);
    result.push(inner);
  }
  return result;
}


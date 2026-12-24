export type DraftTone = 'Concise' | 'Warm' | 'Technical';

export interface DraftReplyRequest {
  brief: string;
  tone: DraftTone;
  baseSnippet?: string;
  rateNote?: string;
  userName?: string;
}

export interface EarningsInsightSummary {
  headline: string;
  highlights: string[];
  topOpportunity: string;
  taxNote: string;
  nextShiftAction: string;
}

export interface EarningsSummaryRequest {
  periodLabel: string;
  sessionsCount: number;
  activeHours: number;
  totalUsd: number;
  totalNetKes: number;
  totalExpensesKes: number;
  netProfitKes: number;
  taxReservePercent: number;
  taxReserveKes: number;
  usdToKes: number;
  dailyGoalUsd: number;
  pendingUsd: number;
  paidUsd: number;
  topPlatforms: { label: string; netHourlyUsd: number; totalUsd: number; hours: number }[];
  topTaskTypes: { label: string; netHourlyUsd: number; totalUsd: number; hours: number }[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('You appear to be offline. Reconnect to use AI drafting and insights.');
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 30_000);

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('AI request timed out. Please try again.');
    }
    throw new Error('Could not reach the server. Check your connection and try again.');
  } finally {
    window.clearTimeout(timeoutId);
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response (e.g., server down or proxy error)
  }
  if (!res.ok) {
    const msg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed (${res.status}). Check your connection and try again.`;
    throw new Error(msg);
  }
  return data as T;
}

export async function draftProposalReply(req: DraftReplyRequest): Promise<string> {
  const data = await postJson<{ draft: string }>('/api/ai/draft-reply', req);
  if (!data.draft) throw new Error('AI returned an empty draft.');
  return data.draft;
}

export async function summarizeEarningsPeriod(
  req: EarningsSummaryRequest
): Promise<EarningsInsightSummary> {
  const data = await postJson<{ summary: EarningsInsightSummary }>(
    '/api/ai/earnings-summary',
    req
  );
  if (!data.summary) throw new Error('AI returned an empty summary.');
  return data.summary;
}

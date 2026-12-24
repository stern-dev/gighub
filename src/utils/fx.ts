const FX_ENDPOINT = 'https://open.er-api.com/v6/latest/USD';

export interface LiveFxResult {
  rate: number;
  syncedAt: string;
}

export async function fetchLiveUsdToKes(): Promise<LiveFxResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(FX_ENDPOINT, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`FX request failed (${res.status}).`);
    }
    const data = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };
    const kes = data?.rates?.KES;
    if (typeof kes !== 'number' || !Number.isFinite(kes) || kes <= 0) {
      throw new Error('KES rate missing from response.');
    }
    return {
      rate: Math.round(kes * 100) / 100,
      syncedAt: new Date().toISOString(),
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

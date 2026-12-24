import type { FxRatesCache, InvoiceCurrency } from '../types';

const FX_ENDPOINT = 'https://open.er-api.com/v6/latest/USD';

export const DEFAULT_FX_RATES: FxRatesCache = {
  KES: 129,
  EUR: 0.92,
  GBP: 0.79,
};

export interface LiveFxResult {
  rate: number; // USD -> KES for existing callers
  rates: FxRatesCache;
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
    const eurRaw = data?.rates?.EUR;
    const gbpRaw = data?.rates?.GBP;
    const rates: FxRatesCache = {
      KES: Math.round(kes * 100) / 100,
      EUR:
        typeof eurRaw === 'number' && Number.isFinite(eurRaw) && eurRaw > 0
          ? Math.round(eurRaw * 10000) / 10000
          : DEFAULT_FX_RATES.EUR,
      GBP:
        typeof gbpRaw === 'number' && Number.isFinite(gbpRaw) && gbpRaw > 0
          ? Math.round(gbpRaw * 10000) / 10000
          : DEFAULT_FX_RATES.GBP,
    };
    return {
      rate: rates.KES,
      rates,
      syncedAt: new Date().toISOString(),
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export function getRatePerUsd(
  currency: InvoiceCurrency,
  usdToKes: number,
  fxRates?: Partial<FxRatesCache>
): number {
  if (currency === 'USD') return 1;
  if (currency === 'KES') return usdToKes > 0 ? usdToKes : DEFAULT_FX_RATES.KES;
  if (currency === 'EUR') {
    return typeof fxRates?.EUR === 'number' && fxRates.EUR > 0
      ? fxRates.EUR
      : DEFAULT_FX_RATES.EUR;
  }
  return typeof fxRates?.GBP === 'number' && fxRates.GBP > 0
    ? fxRates.GBP
    : DEFAULT_FX_RATES.GBP;
}

export function formatInvoiceMoney(
  amount: number,
  currency: InvoiceCurrency
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'KES') {
    return `KES ${Math.round(safe).toLocaleString('en-US')}`;
  }
  const symbol = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
  return `${symbol}${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

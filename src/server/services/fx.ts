import { getStore } from "@/lib/db";
import { CURRENCIES } from "@/lib/currency";
import type { FxRateCache } from "@/lib/types";

const COLLECTION = "fx_rates";
const DOC_ID = "USD";
const CACHE_TTL_MS = 6 * 60 * 60 * 1_000;
const FAILURE_COOLDOWN_MS = 10 * 60 * 1_000;
const PROVIDER = "open.er-api.com";
const PROVIDER_URL = "https://open.er-api.com/v6/latest/USD";
const SUPPLEMENT_NAME = "currency-api";
const SUPPLEMENT_URL =
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json";
const SUPPLEMENT_MIRROR_URL =
  "https://latest.currency-api.pages.dev/v1/currencies/usd.json";
const FALLBACK_NAME = "frankfurter.app";
const FALLBACK_URL = "https://api.frankfurter.app/latest?from=USD";
const FETCH_TIMEOUT_MS = 6_000;

const DISPLAY_CODES = new Set(CURRENCIES.map((currency) => currency.code));

export interface FxSnapshot {
  base: "USD";
  rates: Record<string, number>;
  provider: string;
  providerUpdatedAt: string | null;
  fetchedAt: string | null;
  /** True when numbers are from a cache past its TTL or a failed refresh. */
  stale: boolean;
  /** False when no rate has ever been fetched; the UI then shows USD only. */
  available: boolean;
}

let memo: FxRateCache | null = null;
let lastFailureAt = 0;

/** Keep every well-formed ISO code the feed returns, so the picker can offer all world currencies. */
function onlySupported(rates: Record<string, unknown>): Record<string, number> {
  const result: Record<string, number> = { USD: 1 };
  for (const [code, value] of Object.entries(rates)) {
    if (!/^[A-Z]{3}$/.test(code)) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) continue;
    result[code] = value;
  }
  return result;
}

function snapshotFromCache(cache: FxRateCache, stale: boolean): FxSnapshot {
  return {
    base: "USD",
    rates: cache.rates,
    provider: cache.provider,
    providerUpdatedAt: cache.providerUpdatedAt,
    fetchedAt: cache.fetchedAt,
    stale,
    available: true,
  };
}

export const UNAVAILABLE_SNAPSHOT: FxSnapshot = {
  base: "USD",
  rates: { USD: 1 },
  provider: PROVIDER,
  providerUpdatedAt: null,
  fetchedAt: null,
  stale: true,
  available: false,
};

interface PrimaryResponse {
  result?: string;
  base_code?: string;
  time_last_update_utc?: string;
  rates?: Record<string, number>;
}

interface FallbackResponse {
  base?: string;
  date?: string;
  rates?: Record<string, number>;
}

interface SupplementResponse {
  date?: string;
  usd?: Record<string, number>;
}

/** Lower-case keys from currency-api; keep only currencies the app can display. */
function supplementRates(body: SupplementResponse | null): Record<string, number> {
  const result: Record<string, number> = {};
  if (!body?.usd) return result;
  for (const [code, value] of Object.entries(body.usd)) {
    const upper = code.toUpperCase();
    if (!DISPLAY_CODES.has(upper)) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) continue;
    result[upper] = value;
  }
  return result;
}

async function fetchSupplement(): Promise<{ rates: Record<string, number>; updatedAt: string | null } | null> {
  const body =
    (await getJson<SupplementResponse>(SUPPLEMENT_URL)) ??
    (await getJson<SupplementResponse>(SUPPLEMENT_MIRROR_URL));
  const rates = supplementRates(body);
  if (Object.keys(rates).length === 0) return null;
  return { rates, updatedAt: body?.date ?? null };
}

function hasEveryDisplayedCurrency(rates: Record<string, number>): boolean {
  for (const code of DISPLAY_CODES) {
    if (!(code in rates)) return false;
  }
  return true;
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function fetchRates(previous: FxRateCache | null): Promise<FxRateCache | null> {
  const now = new Date().toISOString();
  const primary = await getJson<PrimaryResponse>(PROVIDER_URL);
  if (primary?.result === "success" && primary.base_code === "USD" && primary.rates) {
    let rates = onlySupported(primary.rates);
    let provider = PROVIDER;
    const providerUpdatedAt = primary.time_last_update_utc ?? null;
    // Some feeds omit CFA francs and other pegged codes; fill only the gaps.
    if (!hasEveryDisplayedCurrency(rates)) {
      const supplement = await fetchSupplement();
      if (supplement) {
        rates = { ...supplement.rates, ...rates };
        provider = `${PROVIDER} + ${SUPPLEMENT_NAME}`;
      }
    }
    return {
      id: DOC_ID,
      base: "USD",
      rates,
      provider,
      providerUpdatedAt,
      fetchedAt: now,
      createdAt: now,
      updatedAt: now,
    };
  }

  const supplement = await fetchSupplement();
  if (supplement) {
    return {
      id: DOC_ID,
      base: "USD",
      rates: { ...supplement.rates, USD: 1 },
      provider: SUPPLEMENT_NAME,
      providerUpdatedAt: supplement.updatedAt,
      fetchedAt: now,
      createdAt: now,
      updatedAt: now,
    };
  }

  const fallback = await getJson<FallbackResponse>(FALLBACK_URL);
  if (fallback?.base === "USD" && fallback.rates) {
    const merged = onlySupported({ ...(previous?.rates ?? {}), ...fallback.rates });
    return {
      id: DOC_ID,
      base: "USD",
      rates: merged,
      provider: FALLBACK_NAME,
      providerUpdatedAt: fallback.date ?? null,
      fetchedAt: now,
      createdAt: now,
      updatedAt: now,
    };
  }
  return null;
}

/**
 * USD-based display rates. Refreshes at most every six hours, falls back to the
 * previous cache (marked stale) and cools down after failures so a request never
 * waits on a dead provider twice in a row. Never used for charging.
 */
export async function getFxSnapshot(options?: { force?: boolean }): Promise<FxSnapshot> {
  const force = options?.force === true;
  const store = getStore().collection<FxRateCache>(COLLECTION);
  if (!memo) memo = await store.get(DOC_ID);

  const age = memo ? Date.now() - new Date(memo.fetchedAt).getTime() : Number.POSITIVE_INFINITY;
  if (!force && memo && age < CACHE_TTL_MS) return snapshotFromCache(memo, false);
  if (!force && Date.now() - lastFailureAt < FAILURE_COOLDOWN_MS && memo) {
    return snapshotFromCache(memo, true);
  }

  const fresh = await fetchRates(memo);
  if (!fresh) {
    lastFailureAt = Date.now();
    return memo ? snapshotFromCache(memo, true) : UNAVAILABLE_SNAPSHOT;
  }

  memo = fresh;
  await store.upsert(fresh);
  lastFailureAt = 0;
  return snapshotFromCache(fresh, false);
}

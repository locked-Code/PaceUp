"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  DEFAULT_CURRENCY,
  convertCents,
  currencyOption,
  formatCurrencyAmount,
  isSupportedCurrency,
} from "@/lib/currency";

export const CURRENCY_STORAGE_KEY = "paceup_currency";

export interface FxClientSnapshot {
  rates: Record<string, number>;
  provider: string;
  providerUpdatedAt: string | null;
  fetchedAt: string | null;
  stale: boolean;
  available: boolean;
}

interface CurrencyContextValue extends FxClientSnapshot {
  currency: string;
  rate: number | null;
  setCurrency: (code: string) => void;
  refresh: () => Promise<void>;
  refreshing: boolean;
  /** Amount in the selected currency, or null when no rate exists for it. */
  convert: (cents: number) => number | null;
  /** Formatted in the selected currency (falls back to USD when no rate). */
  format: (cents: number) => string;
  /** True when the selected currency differs from USD and a rate is known. */
  converted: boolean;
  formatUsd: (cents: number) => string;
}

const CurrencyContext = React.createContext<CurrencyContextValue | null>(null);

function readStoredCurrency(): string | null {
  try {
    const value = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    return value && isSupportedCurrency(value) ? value : null;
  } catch {
    return null;
  }
}

export function formatUsdCents(cents: number | null | undefined): string {
  return formatCurrencyAmount((cents ?? 0) / 100, "USD");
}

export function CurrencyProvider({
  initial,
  initialCurrency = DEFAULT_CURRENCY,
  children,
}: {
  initial: FxClientSnapshot;
  initialCurrency?: string;
  children: React.ReactNode;
}) {
  const [snapshot, setSnapshot] = React.useState<FxClientSnapshot>(initial);
  const [currency, setCurrencyState] = React.useState(
    isSupportedCurrency(initialCurrency) ? initialCurrency : DEFAULT_CURRENCY
  );
  const [refreshing, setRefreshing] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch("/api/fx?refresh=1", { cache: "no-store" });
      if (!response.ok) throw new Error("rate fetch failed");
      const data = (await response.json()) as FxClientSnapshot;
      if (!data || typeof data.rates !== "object") throw new Error("bad payload");
      setSnapshot(data);
    } catch {
      toast.dismiss("fx-refresh");
      toast.error("Could not refresh exchange rates", { id: "fx-refresh", description: "Showing the last known rates." });
    } finally {
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    const stored = readStoredCurrency();
    if (stored && stored !== currency) setCurrencyState(stored);
    if (!snapshot.available || snapshot.stale) void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setCurrency = React.useCallback(
    (code: string) => {
      if (!isSupportedCurrency(code) || code === currency) return;
      setCurrencyState(code);
      try {
        window.localStorage.setItem(CURRENCY_STORAGE_KEY, code);
        document.cookie = `${CURRENCY_STORAGE_KEY}=${code}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
      } catch {
        /* storage may be blocked */
      }
      if (code !== "USD" && !snapshot.rates[code]) {
        void refresh();
      }
      const meta = currencyOption(code);
      toast.success(`Prices shown in ${meta.name}`, {
        id: "currency-changed",
        description:
          code === "USD"
            ? "Amounts are shown in US dollars, the currency used at checkout."
            : "Converted at the latest available rate. Checkout is still charged in USD.",
      });
    },
    [currency, snapshot.rates, refresh]
  );

  const rate = currency === "USD" ? 1 : snapshot.rates[currency] ?? null;

  const value = React.useMemo<CurrencyContextValue>(() => {
    const convert = (cents: number) => (rate === null ? null : convertCents(cents, rate));
    const format = (cents: number) => {
      const amount = convert(cents);
      return amount === null ? formatUsdCents(cents) : formatCurrencyAmount(amount, currency);
    };
    return {
      ...snapshot,
      currency,
      rate,
      setCurrency,
      refresh,
      refreshing,
      convert,
      format,
      converted: rate !== null && currency !== "USD",
      formatUsd: formatUsdCents,
    };
  }, [snapshot, currency, rate, setCurrency, refresh, refreshing]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextValue {
  const ctx = React.useContext(CurrencyContext);
  if (!ctx) throw new Error("useCurrency must be used inside CurrencyProvider");
  return ctx;
}


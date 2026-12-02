export type CurrencyRegion = "Africa" | "Americas" | "Asia" | "Europe" | "Oceania" | "Special";

export interface CurrencyOption {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  region: CurrencyRegion;
  /** Extra search terms, e.g. the everyday name FCFA for the CFA francs. */
  keywords?: string[];
}

/**
 * Display currencies: every active ISO 4217 code plus the IMF drawing right.
 * Prices are stored and charged in USD; these rates only convert what the
 * interface shows. The rate source is a free public FX feed and is always
 * labelled with its fetch time — no invented rates.
 */
export const CURRENCY_REGIONS: { region: CurrencyRegion; codes: string[] }[] = [
  {
    region: "Africa",
    codes: [
      "DZD", "AOA", "BWP", "BIF", "CVE", "XAF", "XOF", "KMF", "CDF", "DJF",
      "EGP", "ERN", "SZL", "ETB", "GMD", "GHS", "GNF", "KES", "LSL", "LRD",
      "LYD", "MGA", "MWK", "MRU", "MUR", "MAD", "MZN", "NAD", "NGN", "RWF",
      "STN", "SCR", "SLE", "SOS", "ZAR", "SSP", "SDG", "TZS", "TND", "UGX",
      "ZMW", "ZWL",
    ],
  },
  {
    region: "Americas",
    codes: [
      "ARS", "BSD", "BBD", "BZD", "BMD", "BOB", "BRL", "CAD", "KYD", "CLP",
      "COP", "CRC", "CUP", "DOP", "XCD", "SVC", "GTQ", "GYD", "HTG", "HNL",
      "JMD", "MXN", "NIO", "PAB", "PYG", "PEN", "TTD", "USD", "UYU", "VES",
    ],
  },
  {
    region: "Asia",
    codes: [
      "AFN", "AMD", "AZN", "BHD", "BDT", "BTN", "BND", "KHR", "CNY", "GEL",
      "HKD", "INR", "IDR", "IRR", "IQD", "ILS", "JPY", "JOD", "KZT", "KWD",
      "KGS", "LAK", "LBP", "MOP", "MYR", "MVR", "MNT", "MMK", "NPR", "KPW",
      "OMR", "PKR", "PHP", "QAR", "SAR", "SGD", "KRW", "LKR", "SYP", "TWD",
      "TJS", "THB", "TRY", "TMT", "AED", "UZS", "VND", "YER",
    ],
  },
  {
    region: "Europe",
    codes: [
      "ALL", "EUR", "BYN", "BAM", "BGN", "CZK", "DKK", "GBP", "HUF", "ISK",
      "CHF", "MDL", "MKD", "NOK", "PLN", "RON", "RUB", "RSD", "SEK", "UAH",
      "GIP",
    ],
  },
  { region: "Oceania", codes: ["AUD", "FJD", "NZD", "PGK", "SBD", "TOP", "VUV", "WST", "XPF"] },
  { region: "Special", codes: ["XDR"] },
];

const ZERO_DECIMALS = new Set([
  "BIF", "CLP", "DJF", "GNF", "ISK", "JPY", "KMF", "KRW", "PYG", "RWF",
  "UGX", "UYI", "VND", "VUV", "XAF", "XOF", "XPF",
]);
const THREE_DECIMALS = new Set(["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"]);

const SEARCH_ALIASES: Record<string, string[]> = {
  XAF: ["FCFA", "CFA", "franc", "central africa", "cameroon", "cameroun", "beac"],
  XOF: ["FCFA", "CFA", "franc", "west africa", "bceao"],
  XPF: ["CFP", "franc", "pacific"],
  XCD: ["east caribbean"],
  XDR: ["special drawing right", "imf"],
  USD: ["dollar", "us"],
  EUR: ["euro"],
  NGN: ["naira"],
  GHS: ["cedi"],
  KES: ["shilling"],
  ZAR: ["rand"],
  EGP: ["pound"],
  CAD: ["dollar"],
  AUD: ["dollar"],
  INR: ["rupee"],
  AED: ["dirham"],
  JPY: ["yen"],
  GBP: ["pound sterling"],
  CNY: ["yuan", "renminbi"],
};

function currencyName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function currencySymbol(code: string): string {
  try {
    const parts = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      currencyDisplay: "narrowSymbol",
    }).formatToParts(1);
    return parts.find((part) => part.type === "currency")?.value ?? code;
  } catch {
    return code;
  }
}

export const CURRENCIES: CurrencyOption[] = CURRENCY_REGIONS.flatMap(({ region, codes }) =>
  codes.map((code) => ({
    code,
    name: currencyName(code),
    symbol: currencySymbol(code),
    decimals: THREE_DECIMALS.has(code) ? 3 : ZERO_DECIMALS.has(code) ? 0 : 2,
    region,
    keywords: SEARCH_ALIASES[code],
  }))
);

const BY_CODE = new Map(CURRENCIES.map((option) => [option.code, option]));

export const DEFAULT_CURRENCY = "USD";

export function currencyOption(code: string): CurrencyOption {
  const known = BY_CODE.get(code);
  if (known) return known;
  const upper = code.toUpperCase();
  return {
    code: upper,
    name: currencyName(upper),
    symbol: currencySymbol(upper),
    decimals: 2,
    region: "Special",
  };
}

export function isSupportedCurrency(code: string): boolean {
  return BY_CODE.has(code);
}

export function searchCurrencies(query: string): CurrencyOption[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return CURRENCIES;
  return CURRENCIES.filter((option) => {
    if (option.code.toLowerCase().includes(needle)) return true;
    if (option.name.toLowerCase().includes(needle)) return true;
    if (option.symbol.toLowerCase() === needle) return true;
    return (option.keywords ?? []).some((word) => word.toLowerCase().includes(needle));
  });
}

export function convertCents(cents: number, rate: number): number {
  return (cents / 100) * rate;
}

export function formatCurrencyAmount(amount: number, code: string): string {
  const meta = currencyOption(code);
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: meta.code,
      minimumFractionDigits: meta.decimals === 0 ? 0 : 2,
      maximumFractionDigits: meta.decimals,
    }).format(amount);
  } catch {
    return `${meta.code} ${amount.toFixed(2)}`;
  }
}

/** Short label for a rate, e.g. 0.9262 or 1,512.40. */
export function formatRate(rate: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: rate >= 100 ? 2 : 4,
  }).format(rate);
}

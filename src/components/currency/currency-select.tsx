"use client";

import * as React from "react";
import { Check, ChevronDown, RefreshCw, Search } from "lucide-react";
import {
  CURRENCIES,
  CURRENCY_REGIONS,
  currencyOption,
  formatRate,
  searchCurrencies,
  type CurrencyOption,
} from "@/lib/currency";
import { useCurrency } from "@/lib/currency-context";
import { cn, timeAgo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function CurrencySelect({
  align = "end",
  className,
  compact = false,
}: {
  align?: "start" | "center" | "end";
  className?: string;
  compact?: boolean;
}) {
  const { currency, setCurrency, rate, rates, fetchedAt, available, stale, refreshing, refresh } = useCurrency();
  const active = CURRENCIES.find((c) => c.code === currency) ?? currencyOption(currency);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");

  const matches = React.useMemo(() => searchCurrencies(query), [query]);
  const grouped = React.useMemo(
    () =>
      CURRENCY_REGIONS.map(({ region }) => ({
        region,
        options: matches.filter((option) => option.region === region),
      })).filter((group) => group.options.length > 0),
    [matches]
  );

  const total = CURRENCIES.length;

  function choose(option: CurrencyOption) {
    if (option.code !== "USD" && !rates[option.code]) return;
    setCurrency(option.code);
    setOpen(false);
    setQuery("");
  }

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={compact ? "icon-sm" : "sm"}
          className={cn("gap-1.5 text-[12px] font-medium", className)}
          aria-label={`Display currency: ${active.name}`}
          title="Display currency"
        >
          <span aria-hidden className="text-[13px] font-semibold text-muted-foreground">{active.symbol}</span>
          {!compact && <span>{active.code}</span>}
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-[320px] overflow-visible">
        <DropdownMenuLabel className="flex items-center justify-between">
          <span>Display currency</span>
          <span className="text-[10px] font-normal text-muted-foreground">{total} currencies</span>
        </DropdownMenuLabel>
        <p className="px-2 pb-2 text-[11px] leading-relaxed text-muted-foreground">
          All world currencies, converted at the latest live rate. You are always charged in USD at checkout.
        </p>
        <div className="px-2 pb-2" onKeyDown={(event) => event.stopPropagation()}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search FCFA, naira, euro…"
              aria-label="Search currencies"
              className="h-8 pl-7 text-[12px]"
              autoComplete="off"
            />
          </div>
        </div>
        <DropdownMenuSeparator />
        <div className="max-h-72 overflow-y-auto pr-0.5">
          {grouped.length === 0 && (
            <p className="px-2 py-6 text-center text-[12px] text-muted-foreground">
              No currency matches “{query.trim()}”.
            </p>
          )}
          {grouped.map((group) => (
            <div key={group.region} className="pb-1">
              <p className="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70">
                {group.region}
              </p>
              {group.options.map((option) => {
                const selected = option.code === currency;
                const rateText = option.code === "USD" ? "1.00" : rates[option.code] ? formatRate(rates[option.code]) : null;
                const disabled = option.code !== "USD" && !rates[option.code];
                return (
                  <button
                    key={option.code}
                    type="button"
                    disabled={disabled}
                    title={disabled ? "No live rate for this currency yet" : option.name}
                    onClick={() => choose(option)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-[3px] px-2 py-1.5 text-left text-[13px] outline-none transition-colors hover:bg-muted focus-visible:bg-muted disabled:cursor-not-allowed disabled:opacity-40",
                      selected && "bg-primary/5"
                    )}
                  >
                    <span aria-hidden className="grid w-9 shrink-0 place-items-center text-[11px] font-semibold text-muted-foreground">
                      {option.symbol}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium text-foreground">{option.code}</span>
                      <span className="ml-1.5 text-muted-foreground">{option.name}</span>
                    </span>
                    {rateText && <span className="tabular-nums text-[11px] text-muted-foreground">{rateText}</span>}
                    {selected && <Check className="size-3.5 shrink-0 text-primary" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <DropdownMenuSeparator />
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="min-w-0 text-[11px] leading-tight text-muted-foreground">
            {available && rate ? (
              <>
                <span className="font-medium text-foreground">
                  1 USD = {formatRate(rate)} {currency}
                </span>
                <span className="block">
                  {fetchedAt ? `Updated ${timeAgo(fetchedAt)}` : "Cached rate"}
                  {stale ? " · may be delayed" : ""}
                </span>
              </>
            ) : (
              <span>Live rates unavailable — showing USD.</span>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={(event) => {
              event.preventDefault();
              void refresh();
            }}
            aria-label="Refresh exchange rates"
            title="Refresh exchange rates"
          >
            <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

"use client";

import * as React from "react";
import { useCurrency } from "@/lib/currency-context";
import { cn } from "@/lib/utils";

/**
 * Renders a USD cent amount in the viewer's selected display currency.
 * The original USD figure is kept as a hint whenever a conversion is applied.
 */
export function Money({
  cents,
  className,
  hint = false,
  hintClassName,
}: {
  cents: number | null | undefined;
  className?: string;
  hint?: boolean;
  hintClassName?: string;
}) {
  const { format, converted, formatUsd } = useCurrency();
  const value = cents ?? 0;
  return (
    <span className={className}>
      {format(value)}
      {hint && converted && (
        <span className={cn("ml-1.5 text-[0.68em] font-normal text-muted-foreground", hintClassName)}>
          ≈ {formatUsd(value)} USD
        </span>
      )}
    </span>
  );
}

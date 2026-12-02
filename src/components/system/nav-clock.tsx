"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

/** Digital clock: 12-hour hh:mm:ss with AM/PM, ticking every second. */
export function NavClock({ className }: { className?: string }) {
  const [now, setNow] = React.useState<Date | null>(null);

  React.useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const hours24 = now ? now.getHours() : null;
  const hours12 = hours24 === null ? 12 : hours24 % 12 || 12;
  const label = now ? `${pad(hours12)}:${pad(now.getMinutes())}:${pad(now.getSeconds())}` : "--:--:--";
  const meridiem = hours24 === null ? "" : hours24 >= 12 ? "PM" : "AM";

  return (
    <time
      dateTime={now?.toISOString()}
      aria-label={now ? `Current time ${label} ${meridiem}` : "Current time"}
      title="Your local time"
      className={cn(
        "inline-flex select-none items-baseline gap-1 rounded-[4px] border border-border/70 bg-card/60 px-2 py-1 font-mono text-[12px] leading-none text-foreground/90",
        className
      )}
    >
      <span className="tabular-nums tracking-tight">{label}</span>
      <span className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">{meridiem}</span>
    </time>
  );
}

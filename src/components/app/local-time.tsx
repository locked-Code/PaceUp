"use client";

import * as React from "react";
import { useUserContext } from "@/components/providers/user-context-provider";
import { formatInTimeZone } from "@/lib/format/local";

/** Renders the viewer's local time from the geo cookie; null until hydrated. */
export function LocalTime({ className }: { className?: string }) {
  const { geo, client, precise, ready } = useUserContext();
  const [now, setNow] = React.useState<Date | null>(null);

  React.useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const timeZone = precise?.timeZone ?? geo?.timeZone ?? client?.timeZone ?? null;
  if (!ready || !now || !timeZone) return null;
  const time = formatInTimeZone(now, timeZone, client?.locale ?? undefined);
  if (!time) return null;

  return (
    <span className={className} title={timeZone}>
      Your local time: {time}
      {geo?.city ? ` · ${geo.city}` : ""}
    </span>
  );
}

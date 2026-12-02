"use client";

import * as React from "react";
import { AlarmClock, CalendarRange, Clock3, TimerOff } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/controls";
import { cn, formatDate } from "@/lib/utils";
import { scheduleState, windowProgress } from "@/lib/scheduling";

function useNow(intervalMs = 1000) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function split(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    overdue: ms < 0,
  };
}

export function Countdown({ target, prefix }: { target: string; prefix?: string }) {
  const now = useNow();
  const diff = new Date(target).getTime() - now;
  const parts = split(diff);
  return (
    <span className={`tabular-nums ${parts.overdue ? "text-red-600 dark:text-red-400" : ""}`}>
      {prefix ? `${prefix} ` : ""}
      {parts.overdue ? "overdue by " : ""}
      {parts.days > 0 ? `${parts.days}d ` : ""}
      {String(parts.hours).padStart(2, "0")}:{String(parts.minutes).padStart(2, "0")}:
      {String(parts.seconds).padStart(2, "0")}
    </span>
  );
}

/**
 * Lifecycle chip for any windowed item: counts down to the start before the
 * window opens, counts down to the deadline while it is workable, and flags
 * the item as expired once the window closes.
 */
export function ScheduleWindow({
  start,
  end,
  showProgress = false,
  className,
}: {
  start: string;
  end: string;
  showProgress?: boolean;
  className?: string;
}) {
  const now = useNow(1000);
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null;
  const state = scheduleState(start, end, now);
  const progress = windowProgress(start, end, now);
  const diff = state === "upcoming" ? startMs - now : endMs - now;
  const parts = split(diff);

  return (
    <span className={cn("inline-flex flex-col gap-1 align-middle", className)}>
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-[3px] border px-1.5 py-0.5 text-[10.5px] tabular-nums",
          state === "expired"
            ? "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400"
            : state === "upcoming"
              ? "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
        )}
        title={`${formatDate(start, "MMM d, HH:mm")} → ${formatDate(end, "MMM d, HH:mm")}`}
      >
        {state === "expired" ? <TimerOff className="size-3" /> : <Clock3 className="size-3" />}
        {state === "expired"
          ? `Expired ${formatDate(end, "MMM d, HH:mm")}`
          : `${state === "upcoming" ? "Starts in " : "Closes in "}${
              parts.days > 0 ? `${parts.days}d ` : ""
            }${String(parts.hours).padStart(2, "0")}:${String(parts.minutes).padStart(2, "0")}:${String(
              parts.seconds
            ).padStart(2, "0")}`}
      </span>
      {showProgress && state === "active" && (
        <span
          className="block h-1 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label={`${progress}% elapsed`}
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span className="block h-full bg-primary" style={{ width: `${progress}%` }} />
        </span>
      )}
    </span>
  );
}

export function ProjectTimeline({
  startDate,
  endDate,
  nextDue,
}: {
  startDate: string;
  endDate: string;
  nextDue?: { title: string; dueDate: string } | null;
}) {
  const now = useNow(30_000);
  const start = new Date(startDate).getTime();
  const end = new Date(endDate).getTime();
  const span = Math.max(1, end - start);
  const elapsed = Math.min(100, Math.max(0, Math.round(((now - start) / span) * 100)));
  const remaining = end - now;
  const days = Math.ceil(remaining / 86_400_000);

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[12px] font-medium">
            <CalendarRange className="size-3.5 text-muted-foreground" />
            {formatDate(startDate, "MMM d, HH:mm")} → {formatDate(endDate, "MMM d, HH:mm")}
          </p>
          <p className={`text-[12px] font-semibold ${remaining < 0 ? "text-red-600 dark:text-red-400" : ""}`}>
            {remaining < 0 ? `${Math.abs(days)} days past the end date` : `${days} day${days === 1 ? "" : "s"} left`}
          </p>
        </div>
        <Progress value={elapsed} aria-label={`${elapsed}% of the project window elapsed`} />
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>{elapsed}% of the window elapsed</span>
          {nextDue ? (
            <span className="inline-flex items-center gap-1.5">
              <AlarmClock className="size-3" />
              <span className="max-w-[220px] truncate">{nextDue.title}</span>
              <Countdown target={nextDue.dueDate} />
            </span>
          ) : (
            <span>No open deadlines</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
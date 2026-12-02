"use client";

import * as React from "react";
import Link from "next/link";
import {
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type { GlobalCalendarData, GlobalCalendarRow } from "@/server/services/calendar";
import type { Task } from "@/lib/types";
import { dateOnly } from "@/lib/scheduling";
import { TASK_STATUS_META } from "@/lib/constants";
import { cn, formatDate, isOverdue, relativeDayLabel } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TaskStatusBadge } from "@/components/app/status-badges";

type Mode = "month" | "week" | "agenda";
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const STATUS_LABEL: Record<string, string> = {
  completed: "completed",
  in_progress: "in progress",
  not_started: "not started",
  pending: "pending",
};

function statusLabel(row: GlobalCalendarRow) {
  if (row.kind === "task") return TASK_STATUS_META[row.status as Task["status"]]?.label ?? row.status;
  if (row.kind === "todo") return row.status === "completed" ? "done" : isOverdue(row.endDate) ? "overdue" : "open";
  return STATUS_LABEL[row.status] ?? row.status.replace("_", " ");
}

function rowHref(row: GlobalCalendarRow) {
  if (row.kind === "todo") return "/app/todos";
  if (row.kind === "task") return `/app/projects/${row.projectId}?tab=tasks&task=${row.id}`;
  return `/app/projects/${row.projectId}?tab=plan`;
}

function rowTone(row: GlobalCalendarRow) {
  if (row.kind === "todo") {
    if (row.status === "completed") return "border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200";
    if (isOverdue(row.endDate)) return "border-amber-500/30 bg-amber-500/12 text-amber-900 dark:text-amber-200";
    return "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-200";
  }
  if (row.kind !== "task") {
    if (row.status === "completed") return "border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200";
    if (row.status === "blocked") return "border-red-500/30 bg-red-500/12 text-red-800 dark:text-red-200";
    if (row.status === "in_progress") return "border-primary/25 bg-primary/8 text-primary";
    return "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200";
  }
  if (row.status === "approved") return "border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200";
  if (row.status === "blocked") return "border-red-500/30 bg-red-500/12 text-red-800 dark:text-red-200";
  if (row.status === "submitted") return "border-violet-500/30 bg-violet-500/12 text-violet-800 dark:text-violet-200";
  if (isOverdue(row.endDate, row.status)) return "border-amber-500/30 bg-amber-500/12 text-amber-900 dark:text-amber-200";
  return "border-primary/25 bg-primary/8 text-primary";
}

function RowStatus({ row }: { row: GlobalCalendarRow }) {
  if (row.kind === "task") return <TaskStatusBadge status={row.status as Task["status"]} />;
  return (
    <Badge variant={row.status === "completed" ? "success" : row.kind === "todo" ? "muted" : "info"}>
      {statusLabel(row)}
    </Badge>
  );
}

export function GlobalCalendarView({ data, currentUserId }: { data: GlobalCalendarData; currentUserId: string }) {
  const [mode, setMode] = React.useState<Mode>("month");
  const [anchor, setAnchor] = React.useState<Date>(new Date());
  const [projectId, setProjectId] = React.useState("all");
  const [onlyMine, setOnlyMine] = React.useState(false);

  const rows = React.useMemo(
    () =>
      data.rows.filter(
        (row) => (projectId === "all" || row.projectId === projectId) && (!onlyMine || row.assigneeIds.includes(currentUserId))
      ),
    [data.rows, projectId, onlyMine, currentUserId]
  );

  const byDay = React.useMemo(() => {
    const map = new Map<string, GlobalCalendarRow[]>();
    for (const row of rows) {
      const day = dateOnly(row.endDate)!;
      const list = map.get(day) ?? [];
      list.push(row);
      map.set(day, list);
    }
    return map;
  }, [rows]);

  const days =
    mode === "month"
      ? eachDayOfInterval({
          start: startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 }),
          end: endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 }),
        })
      : eachDayOfInterval({
          start: startOfWeek(anchor, { weekStartsOn: 1 }),
          end: endOfWeek(anchor, { weekStartsOn: 1 }),
        });

  const agendaDays = React.useMemo(() => {
    const entries = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    return entries.slice(0, 60);
  }, [byDay]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-[4px] border border-border bg-card p-0.5">
          {(["month", "week", "agenda"] as Mode[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setMode(item)}
              className={cn(
                "h-7 rounded-[3px] px-2.5 text-[11px] font-medium capitalize",
                mode === item ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
              aria-pressed={mode === item}
            >
              {item}
            </button>
          ))}
        </div>
        {mode !== "agenda" && (
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous period"
              onClick={() => setAnchor(mode === "month" ? subMonths(anchor, 1) : subWeeks(anchor, 1))}
            >
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setAnchor(new Date())}>
              Today
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next period"
              onClick={() => setAnchor(mode === "month" ? addMonths(anchor, 1) : addWeeks(anchor, 1))}
            >
              <ChevronRight />
            </Button>
            <span className="ml-1 text-[12px] font-medium">
              {mode === "month" ? format(anchor, "MMMM yyyy") : `Week of ${format(startOfWeek(anchor, { weekStartsOn: 1 }), "MMM d")}`}
            </span>
          </div>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select value={projectId} onValueChange={setProjectId}>
            <SelectTrigger className="h-7 w-[180px] text-[11px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              {data.projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(e) => setOnlyMine(e.target.checked)}
              className="size-3.5 accent-[var(--primary)]"
            />
            Only mine
          </label>
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground">
        Tasks, phases, batches and your private to-dos share one calendar. Each day shows planned hours from task
        estimates. Drag-and-drop rescheduling lives in each project’s calendar, where the server validates the move
        against that project’s phase and batch windows.
      </p>

      {mode === "agenda" ? (
        agendaDays.length === 0 ? (
          <EmptyState icon={<CalendarDays className="size-5" />} title="No deadlines" description="Tasks in your projects will appear here." />
        ) : (
          <div className="space-y-4">
            {agendaDays.map(([day, dayRows]) => (
              <div key={day}>
                <div className="mb-2 flex items-center gap-2">
                  <h3 className="text-[12px] font-semibold">{formatDate(day, "EEEE, MMM d")}</h3>
                  <span className="text-[10px] text-muted-foreground">{relativeDayLabel(day)}</span>
                  <Badge variant="muted">{dayRows.length}</Badge>
                </div>
                <ul className="space-y-1.5">
                  {dayRows.map((row) => (
                    <li key={`${row.id}-${day}`}>
                      <Link
                        href={rowHref(row)}
                        className="flex flex-wrap items-center gap-2 rounded-[4px] border border-border bg-card px-3 py-2 text-[12px] hover:bg-muted/50"
                      >
                        <span className="size-2 rounded-[2px]" style={{ backgroundColor: row.projectAccent }} aria-hidden />
                        <span className="min-w-0 flex-1 truncate font-medium">{row.title}</span>
                        <span className="truncate text-[11px] text-muted-foreground">{row.projectTitle}</span>
                        <RowStatus row={row} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="grid grid-cols-7 border-b border-border bg-muted/40">
            {WEEKDAYS.map((day) => (
              <div key={day} className="px-2 py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {mode === "month" ? day : `${day} ${format(days[WEEKDAYS.indexOf(day)], "d")}`}
              </div>
            ))}
          </div>
          <div className={cn("grid grid-cols-7", mode === "month" ? "auto-rows-[104px]" : "auto-rows-[minmax(220px,auto)]")}>
            {days.map((day) => {
              const dayKey = format(day, "yyyy-MM-dd");
              const dayRows = byDay.get(dayKey) ?? [];
              const muted = mode === "month" && !isSameMonth(day, anchor);
              const dayHours = dayRows.reduce((sum, row) => sum + (row.hours ?? 0), 0);
              return (
                <div
                  key={dayKey}
                  className={cn(
                    "border-b border-r border-border p-1.5 [&:nth-child(7n)]:border-r-0",
                    muted && "bg-muted/20 text-muted-foreground",
                    isToday(day) && "bg-primary/[0.04]"
                  )}
                >
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <div
                      className={cn(
                        "flex size-5 items-center justify-center rounded-full text-[10px] font-medium",
                        isToday(day) && "bg-primary text-primary-foreground"
                      )}
                    >
                      {format(day, "d")}
                    </div>
                    {dayHours > 0 && (
                      <span className="rounded-[3px] bg-muted px-1 py-0.5 text-[9px] font-medium text-muted-foreground">
                        {dayHours % 1 === 0 ? dayHours : dayHours.toFixed(1)}h
                      </span>
                    )}
                  </div>
                  <div className="space-y-0.5">
                    {dayRows.slice(0, mode === "month" ? 3 : 12).map((row) => (
                      <Link
                        key={`${row.kind}-${row.id}`}
                        href={rowHref(row)}
                        title={`${row.title} · ${row.projectTitle} · ${statusLabel(row)}`}
                        className={cn(
                          "block truncate rounded-[2px] border-l-2 px-1 py-0.5 text-[10px] leading-4 hover:brightness-95",
                          rowTone(row)
                        )}
                      >
                        <span className="mr-1 inline-block size-1.5 rounded-full align-middle" style={{ backgroundColor: row.projectAccent }} aria-hidden />
                        {row.kind !== "task" && <span className="mr-1 font-semibold uppercase">{row.kind}</span>}
                        {row.title}
                      </Link>
                    ))}
                    {dayRows.length > (mode === "month" ? 3 : 12) && (
                      <p className="px-1 text-[9px] text-muted-foreground">+{dayRows.length - (mode === "month" ? 3 : 12)} more</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1"><span className="size-2 rounded-[2px] bg-primary/60" /> active</span>
        <span className="flex items-center gap-1"><span className="size-2 rounded-[2px] bg-amber-500/60" /> overdue</span>
        <span className="flex items-center gap-1"><span className="size-2 rounded-[2px] bg-violet-500/60" /> in review</span>
        <span className="flex items-center gap-1"><span className="size-2 rounded-[2px] bg-emerald-500/60" /> approved / done</span>
        <span className="flex items-center gap-1"><span className="size-2 rounded-[2px] bg-sky-500/60" /> phase or batch</span>
        <span className="flex items-center gap-1"><span className="size-2 rounded-[2px] bg-slate-500/60" /> personal to-do</span>
        <span>· squares show each project’s accent colour · the h badge is estimated effort due that day</span>
      </div>
    </div>
  );
}

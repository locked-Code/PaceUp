"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import { AlertTriangle, ChevronLeft, ChevronRight, Lock, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { Task } from "@/lib/types";
import type { CalendarData, GanttRow } from "@/server/services/calendar";
import { dateOnly, projectWeekNumber } from "@/lib/scheduling";
import { cn, formatDate, isOverdue, relativeDayLabel } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { TaskStatusBadge } from "@/components/app/status-badges";
import { updateTaskAction } from "@/server/actions/projects";

type Mode = "month" | "week" | "agenda" | "gantt";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function taskColor(task: Task) {
  if (task.status === "approved") return "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-500/30";
  if (task.status === "blocked") return "bg-red-500/15 text-red-800 dark:text-red-200 border-red-500/30";
  if (task.status === "submitted") return "bg-violet-500/15 text-violet-800 dark:text-violet-200 border-violet-500/30";
  if (task.status === "cancelled") return "bg-muted text-muted-foreground border-border";
  if (isOverdue(task.dueDate, task.status)) return "bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-500/30";
  return "bg-primary/10 text-primary border-primary/25";
}

export function CalendarView({
  data,
  ganttRows,
  ganttAllowed,
  planName,
}: {
  data: CalendarData;
  ganttRows: GanttRow[];
  ganttAllowed: boolean;
  planName: string;
}) {
  const router = useRouter();
  const [mode, setMode] = React.useState<Mode>("month");
  const [anchor, setAnchor] = React.useState<Date>(new Date());
  const [dragging, setDragging] = React.useState<Task | null>(null);
  const [dragOver, setDragOver] = React.useState<string | null>(null);

  const { project, tasks, conflicts, overdue, variance } = data;
  const projectStart = dateOnly(project.startDate)!;
  const projectEnd = dateOnly(project.endDate)!;

  function moveTaskToDay(task: Task, day: Date) {
    const target = format(day, "yyyy-MM-dd");
    const start = dateOnly(task.startDate)!;
    const due = dateOnly(task.dueDate)!;
    const spanDays = Math.round((parseISO(due).getTime() - parseISO(start).getTime()) / 86_400_000);
    const newStart = target;
    const newDue = format(addDays(parseISO(target), spanDays), "yyyy-MM-dd");
    if (newStart < projectStart || newDue > projectEnd) {
      toast.error("Tasks must stay inside the project window.");
      return;
    }
    if (newStart === start) return;
    void (async () => {
      const result = await updateTaskAction(project.id, task.id, {
        phaseId: task.phaseId,
        batchId: task.batchId,
        title: task.title,
        description: task.description,
        acceptanceCriteria: task.acceptanceCriteria,
        priority: task.priority,
        startDate: newStart,
        dueDate: newDue,
        estimateHours: task.estimateHours ?? null,
        dependencies: task.dependencies,
        assigneeIds: task.assigneeIds,
        checklist: task.checklist,
        attachmentIds: task.attachmentIds,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`“${task.title}” moved to ${formatDate(newStart, "MMM d")}.`);
      const nextConflicts = result.data?.conflicts ?? [];
      if (nextConflicts.length) {
        toast.warning("This creates a scheduling conflict for a shared assignee.", {
          description: nextConflicts.slice(0, 3).map((c) => `${c.name}: ${c.taskTitle}`).join(" · "),
        });
      }
      router.refresh();
    })();
  }

  const viewButtons: { key: Mode; label: string; locked?: boolean }[] = [
    { key: "month", label: "Month" },
    { key: "week", label: "Week" },
    { key: "agenda", label: "Agenda" },
    { key: "gantt", label: "Gantt", locked: !ganttAllowed },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-[4px] border border-border bg-card p-0.5">
          {viewButtons.map((button) => (
            <button
              key={button.key}
              type="button"
              onClick={() => {
                if (button.locked) {
                  toast.info("Gantt timelines are included with Premium.");
                  return;
                }
                setMode(button.key);
              }}
              className={cn(
                "flex h-7 items-center gap-1 rounded-[3px] px-2.5 text-[11px] font-medium",
                mode === button.key ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
              aria-pressed={mode === button.key}
            >
              {button.locked && <Lock className="size-3" />}
              {button.label}
            </button>
          ))}
        </div>
        {mode !== "gantt" && mode !== "agenda" && (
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
          </div>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span>Project weeks start on {formatDate(project.startDate, "MMM d")}</span>
          {overdue.length > 0 && <Badge variant="destructive">{overdue.length} overdue</Badge>}
          {conflicts.length > 0 && <Badge variant="warning">{conflicts.length} conflicts</Badge>}
        </div>
      </div>

      <Alert variant="info">
        Drag a task to another day to reschedule it. The server re-validates task dates against the batch, phase and
        project windows — invalid moves are rejected, never silently applied.
      </Alert>

      {mode === "month" && (
        <MonthGrid
          anchor={anchor}
          projectStart={projectStart}
          tasks={tasks}
          dragging={dragging}
          dragOver={dragOver}
          setDragging={setDragging}
          setDragOver={setDragOver}
          onDropDay={moveTaskToDay}
        />
      )}

      {mode === "week" && (
        <WeekGrid
          anchor={anchor}
          projectStart={projectStart}
          tasks={tasks}
          dragging={dragging}
          onDragStart={setDragging}
          onDropDay={moveTaskToDay}
        />
      )}

      {mode === "agenda" && <Agenda tasks={tasks} projectStart={projectStart} />}

      {mode === "gantt" &&
        (ganttAllowed ? (
          <Gantt rows={ganttRows} data={data} />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <Sparkles className="size-4 text-primary" /> Premium Gantt timelines
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-[13px] text-muted-foreground">
                Gantt timelines with dependency arrows are part of Premium. You are on the {planName} plan. The calendar,
                agenda, drag-and-drop rescheduling and server-side conflict checks remain available.
              </p>
              <Button asChild>
                <Link href="/app/billing">Compare plans</Link>
              </Button>
            </CardContent>
          </Card>
        ))}

      {(conflicts.length > 0 || variance.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <AlertTriangle className="size-4 text-amber-500" /> Assignee conflicts
              </CardTitle>
            </CardHeader>
            <CardContent>
              {conflicts.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">No overlapping assignments.</p>
              ) : (
                <ul className="space-y-2.5">
                  {conflicts.slice(0, 8).map((conflict) => (
                    <li key={`${conflict.first.id}-${conflict.second.id}`} className="text-[12px]">
                      <p className="font-medium">
                        {conflict.first.title} ↔ {conflict.second.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Shared assignee{conflict.assigneeNames.length === 1 ? "" : "s"}:{" "}
                        {conflict.assigneeNames.join(", ") || "teammate"} · advisory only
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Schedule variance</CardTitle>
            </CardHeader>
            <CardContent>
              {variance.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">Approved work is on schedule.</p>
              ) : (
                <ul className="space-y-2">
                  {variance.slice(0, 8).map(({ task, days }) => (
                    <li key={task.id} className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="truncate">{task.title}</span>
                      <span className={days > 0 ? "font-medium text-red-600 dark:text-red-400" : "font-medium text-emerald-600 dark:text-emerald-400"}>
                        {days > 0 ? `${days}d late` : `${Math.abs(days)}d early`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function MonthGrid({
  anchor,
  projectStart,
  tasks,
  dragging,
  dragOver,
  setDragging,
  setDragOver,
  onDropDay,
}: {
  anchor: Date;
  projectStart: string;
  tasks: Task[];
  dragging: Task | null;
  dragOver: string | null;
  setDragging: (task: Task | null) => void;
  setDragOver: React.Dispatch<React.SetStateAction<string | null>>;
  onDropDay: (task: Task, day: Date) => void;
}) {
  const monthStart = startOfMonth(anchor);
  const monthEnd = endOfMonth(anchor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const weeks: Date[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <div className="min-w-[760px]">
        <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-border bg-muted/40 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <div className="px-2 py-2">Week</div>
          {WEEKDAYS.map((day) => (
            <div key={day} className="border-l border-border px-2 py-2">
              {day}
            </div>
          ))}
        </div>
        {weeks.map((week) => {
          const first = format(week[0], "yyyy-MM-dd");
          const weekNumber = projectWeekNumber(projectStart, first);
          return (
            <div key={first} className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-border last:border-b-0">
              <div className="flex items-start justify-center border-r border-border px-1 py-2 text-[10px] text-muted-foreground">
                W{weekNumber > 0 ? weekNumber : "–"}
              </div>
              {week.map((day) => {
                const key = format(day, "yyyy-MM-dd");
                const dayTasks = tasks.filter((task) => {
                  const start = dateOnly(task.startDate)!;
                  const due = dateOnly(task.dueDate)!;
                  return key >= start && key <= due && task.status !== "cancelled";
                });
                const today = isSameDay(day, new Date());
                return (
                  <div
                    key={key}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragOver(key);
                    }}
                    onDragLeave={() => setDragOver((prev) => (prev === key ? null : prev))}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDragOver(null);
                      if (dragging) onDropDay(dragging, day);
                      setDragging(null);
                    }}
                    className={cn(
                      "min-h-[96px] space-y-1 border-l border-border p-1.5",
                      !isSameMonth(day, anchor) && "bg-muted/25",
                      dragOver === key && "bg-primary/[0.06] ring-1 ring-inset ring-primary/30"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "flex size-5 items-center justify-center rounded-full text-[10px] font-medium",
                          today ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                        )}
                      >
                        {format(day, "d")}
                      </span>
                      {dayTasks.length > 0 && <span className="text-[9px] text-muted-foreground">{dayTasks.length}</span>}
                    </div>
                    {dayTasks.slice(0, 3).map((task) => (
                      <Link
                        key={task.id}
                        href={`/app/projects/${task.projectId}?tab=tasks&task=${task.id}`}
                        draggable
                        onDragStart={() => setDragging(task)}
                        onDragEnd={() => setDragging(null)}
                        className={cn("block truncate rounded-[2px] border px-1 py-0.5 text-[10px]", taskColor(task))}
                        title={task.title}
                      >
                        {task.title}
                      </Link>
                    ))}
                    {dayTasks.length > 3 && (
                      <p className="text-[9px] text-muted-foreground">+{dayTasks.length - 3} more</p>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WeekGrid({
  anchor,
  projectStart,
  tasks,
  dragging,
  onDragStart,
  onDropDay,
}: {
  anchor: Date;
  projectStart: string;
  tasks: Task[];
  dragging: Task | null;
  onDragStart: (task: Task | null) => void;
  onDropDay: (task: Task, day: Date) => void;
}) {
  const start = startOfWeek(anchor, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start, end: addDays(start, 6) });
  return (
    <div className="grid gap-2 md:grid-cols-7">
      {days.map((day) => {
        const key = format(day, "yyyy-MM-dd");
        const dayTasks = tasks.filter((task) => {
          const s = dateOnly(task.startDate)!;
          const d = dateOnly(task.dueDate)!;
          return key >= s && key <= d && task.status !== "cancelled";
        });
        return (
          <div
            key={key}
            className={cn("min-h-[220px] rounded-lg border border-border bg-card p-2", isSameDay(day, new Date()) && "border-primary/40")}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              if (dragging) onDropDay(dragging, day);
              onDragStart(null);
            }}
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-medium">
                {format(day, "EEE d")}
                <span className="ml-1 text-[9px] text-muted-foreground">W{projectWeekNumber(projectStart, key)}</span>
              </p>
            </div>
            <div className="space-y-1.5">
              {dayTasks.map((task) => (
                <Link
                  key={task.id}
                  href={`/app/projects/${task.projectId}?tab=tasks&task=${task.id}`}
                  draggable
                  onDragStart={() => onDragStart(task)}
                  onDragEnd={() => onDragStart(null)}
                  className={cn("block rounded-[3px] border px-1.5 py-1 text-[11px]", taskColor(task))}
                >
                  {task.title}
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Agenda({ tasks, projectStart }: { tasks: Task[]; projectStart: string }) {
  const sorted = [...tasks]
    .filter((t) => t.status !== "cancelled")
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <ul className="divide-y divide-border">
        {sorted.map((task) => (
          <li key={task.id} className="flex flex-wrap items-center gap-2.5 px-4 py-2.5">
            <span className="w-14 text-[10px] font-medium text-muted-foreground">
              W{projectWeekNumber(projectStart, dateOnly(task.startDate)!)}
            </span>
            <TaskStatusBadge status={task.status} />
            <Link
              href={`/app/projects/${task.projectId}?tab=tasks&task=${task.id}`}
              className="min-w-0 flex-1 truncate text-[13px] font-medium hover:text-primary"
            >
              {task.title}
            </Link>
            <span className="text-[11px] text-muted-foreground">
              {formatDate(task.startDate, "MMM d")} → {formatDate(task.dueDate, "MMM d")}
            </span>
            <span className={cn("text-[11px]", isOverdue(task.dueDate, task.status) ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
              {relativeDayLabel(task.dueDate)}
            </span>
          </li>
        ))}
        {sorted.length === 0 && <li className="px-4 py-10 text-center text-[12px] text-muted-foreground">No scheduled tasks.</li>}
      </ul>
    </div>
  );
}

function Gantt({ rows, data }: { rows: GanttRow[]; data: CalendarData }) {
  const { project } = data;
  const start = parseISO(dateOnly(project.startDate)!);
  const end = parseISO(dateOnly(project.endDate)!);
  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1);

  if (!rows.length) {
    return <p className="rounded-lg border border-dashed border-border py-10 text-center text-[12px] text-muted-foreground">Add phases and batches to see the timeline.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <div className="min-w-[860px]">
        <div className="flex border-b border-border bg-muted/40 text-[10px] text-muted-foreground">
          <div className="w-[220px] shrink-0 px-3 py-2 font-semibold uppercase tracking-wider">Item</div>
          <div className="relative flex-1 px-2 py-2">
            <span>{formatDate(project.startDate)}</span>
            <span className="absolute right-2">{formatDate(project.endDate)}</span>
          </div>
        </div>
        <ul>
          {rows.map((row) => {
            const rowStart = Math.max(0, Math.round((parseISO(dateOnly(row.startDate)!).getTime() - start.getTime()) / 86_400_000));
            const rowEnd = Math.round((parseISO(dateOnly(row.endDate)!).getTime() - start.getTime()) / 86_400_000) + 1;
            const left = (rowStart / totalDays) * 100;
            const width = Math.max(1, ((rowEnd - rowStart) / totalDays) * 100);
            const color =
              row.kind === "phase" ? "bg-primary/70" : row.kind === "batch" ? "bg-sky-500/60" : row.status === "approved" ? "bg-emerald-500/70" : row.status === "blocked" ? "bg-red-500/60" : "bg-primary/35";
            return (
              <li key={`${row.kind}-${row.id}`} className="flex items-center border-b border-border/60 last:border-b-0">
                <div
                  className="w-[220px] shrink-0 truncate px-3 py-1.5 text-[11px]"
                  style={{ paddingLeft: 12 + row.depth * 16 }}
                  title={row.title}
                >
                  <span className="mr-1 text-[9px] uppercase tracking-wide text-muted-foreground">{row.kind[0]}</span>
                  {row.title}
                </div>
                <div className="relative h-8 flex-1">
                  <div
                    className={cn("absolute top-1/2 h-3 -translate-y-1/2 rounded-[2px]", color)}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={`${row.title} · ${formatDate(row.startDate, "MMM d")} → ${formatDate(row.endDate, "MMM d")}`}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

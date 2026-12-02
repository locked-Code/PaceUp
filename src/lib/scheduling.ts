import type { Batch, Phase, Task } from "@/lib/types";

export interface DateRange {
  startDate: string;
  endDate: string;
  title?: string;
}

export function dateOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export function toIsoDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T00:00:00.000Z`;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
}

/** Compose a date input (`YYYY-MM-DD`) and a clock input (`HH:mm`) into a UTC ISO stamp. */
export function toIsoStamp(date: string, time = "00:00"): string {
  const day = date.slice(0, 10);
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : "00:00";
  const d = new Date(`${day}T${clock}:00.000Z`);
  return Number.isNaN(d.getTime()) ? `${day}T00:00:00.000Z` : d.toISOString();
}

function stamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : ms;
}

export type ScheduleState = "upcoming" | "active" | "expired";

export function scheduleState(start: string, end: string, now = Date.now()): ScheduleState {
  const s = stamp(start);
  const e = stamp(end);
  if (s === null || e === null) return "active";
  if (now < s) return "upcoming";
  if (now > e) return "expired";
  return "active";
}

/** 0–100 position of `now` inside the window; clamps outside the window. */
export function windowProgress(start: string, end: string, now = Date.now()): number {
  const s = stamp(start);
  const e = stamp(end);
  if (s === null || e === null || e <= s) return 0;
  return Math.min(100, Math.max(0, Math.round(((now - s) / (e - s)) * 100)));
}

export function validateDateRange(range: DateRange, label = "Dates"): string | null {
  const start = stamp(range.startDate);
  const end = stamp(range.endDate);
  if (start === null || end === null) return `${label}: both start and end dates are required.`;
  if (start > end) return `${label}: the start must be before the end.`;
  return null;
}

export function validateWithinRange(
  child: DateRange,
  parent: DateRange,
  childLabel: string,
  parentLabel: string
): string | null {
  const childError = validateDateRange(child, childLabel);
  if (childError) return childError;
  const cs = stamp(child.startDate)!;
  const ce = stamp(child.endDate)!;
  const ps = stamp(parent.startDate)!;
  const pe = stamp(parent.endDate)!;
  if (cs < ps || ce > pe) {
    return `${childLabel} must stay inside the ${parentLabel} window (${dateOnly(parent.startDate)} → ${dateOnly(parent.endDate)}).`;
  }
  return null;
}

export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  const as = stamp(a.startDate)!;
  const ae = stamp(a.endDate)!;
  const bs = stamp(b.startDate)!;
  const be = stamp(b.endDate)!;
  return as <= be && bs <= ae;
}

export function validateSiblingOverlap(
  candidate: DateRange & { id?: string },
  siblings: DateRange[],
  allowParallel: boolean,
  label: string
): string | null {
  if (allowParallel) return null;
  for (const sibling of siblings) {
    if (candidate.id && (sibling as { id?: string }).id === candidate.id) continue;
    if (rangesOverlap(candidate, sibling)) {
      return `This ${label.toLowerCase()} overlaps “${sibling.title ?? "another item"}”. Enable parallel ${label.toLowerCase()}s or adjust the dates.`;
    }
  }
  return null;
}

export function validateTaskSchedule(
  task: { startDate: string; endDate: string },
  batch: DateRange,
  phase: DateRange,
  project: DateRange
): string | null {
  return (
    validateWithinRange(task, batch, "Task", "batch") ??
    validateWithinRange(task, phase, "Task", "phase") ??
    validateWithinRange(task, project, "Task", "project")
  );
}

/**
 * Returns other tasks assigned to the same user that overlap the candidate
 * window. Approved/cancelled tasks are ignored. This is advisory — PaceUp
 * warns about conflicts rather than blocking parallel work.
 */
export function findAssigneeConflicts(
  candidate: { id?: string; startDate: string; endDate: string; assigneeIds: string[]; parallel?: boolean },
  tasks: Task[]
): Task[] {
  if (candidate.parallel) return [];
  const start = stamp(candidate.startDate);
  const end = stamp(candidate.endDate);
  if (start === null || end === null) return [];
  return tasks.filter(
    (t) =>
      t.id !== candidate.id &&
      !t.parallel &&
      !["approved", "cancelled"].includes(t.status) &&
      t.assigneeIds.some((id) => candidate.assigneeIds.includes(id)) &&
      rangesOverlap({ startDate: t.startDate, endDate: t.dueDate }, candidate)
  );
}

export function taskProgress(task: Pick<Task, "status" | "checklist">): number {
  if (task.status === "approved") return 100;
  if (task.status === "cancelled") return 0;
  if (task.status === "submitted") return 95;
  if (task.checklist.length) {
    const done = task.checklist.filter((c) => c.done).length;
    return Math.round((done / task.checklist.length) * 90);
  }
  switch (task.status) {
    case "in_progress":
      return 50;
    case "changes_requested":
      return 40;
    case "blocked":
      return 20;
    case "ready":
      return 10;
    default:
      return 0;
  }
}

export function containerProgress(tasks: Task[]): number {
  const relevant = tasks.filter((t) => t.status !== "cancelled");
  if (!relevant.length) return 0;
  return Math.round(relevant.reduce((sum, t) => sum + taskProgress(t), 0) / relevant.length);
}

export function phaseTasks(phase: Phase, tasks: Task[]): Task[] {
  return tasks.filter((t) => t.phaseId === phase.id);
}

export function batchTasks(batch: Batch, tasks: Task[]): Task[] {
  return tasks.filter((t) => t.batchId === batch.id);
}

export function projectWeekNumber(projectStart: string, date: string): number {
  const start = new Date(`${dateOnly(projectStart)}T00:00:00Z`).getTime();
  const current = new Date(`${dateOnly(date)}T00:00:00Z`).getTime();
  return Math.floor((current - start) / (7 * 86_400_000)) + 1;
}

export function scheduleVarianceDays(plannedEnd: string, actualEnd: string): number {
  return Math.round(
    (new Date(`${dateOnly(actualEnd)}T00:00:00Z`).getTime() - new Date(`${dateOnly(plannedEnd)}T00:00:00Z`).getTime()) /
      86_400_000
  );
}

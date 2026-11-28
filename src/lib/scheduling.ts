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

export function validateDateRange(range: DateRange, label = "Dates"): string | null {
  const start = dateOnly(range.startDate);
  const end = dateOnly(range.endDate);
  if (!start || !end) return `${label}: both start and end dates are required.`;
  if (start > end) return `${label}: start date must be on or before the end date.`;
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
  const cs = dateOnly(child.startDate)!;
  const ce = dateOnly(child.endDate)!;
  const ps = dateOnly(parent.startDate)!;
  const pe = dateOnly(parent.endDate)!;
  if (cs < ps || ce > pe) {
    return `${childLabel} dates must stay within the ${parentLabel} window (${ps} → ${pe}).`;
  }
  return null;
}

export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  const as = dateOnly(a.startDate)!;
  const ae = dateOnly(a.endDate)!;
  const bs = dateOnly(b.startDate)!;
  const be = dateOnly(b.endDate)!;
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
  candidate: { id?: string; startDate: string; endDate: string; assigneeIds: string[] },
  tasks: Task[]
): Task[] {
  const start = dateOnly(candidate.startDate);
  const end = dateOnly(candidate.endDate);
  if (!start || !end) return [];
  return tasks.filter(
    (t) =>
      t.id !== candidate.id &&
      !["approved", "cancelled"].includes(t.status) &&
      t.assigneeIds.some((id) => candidate.assigneeIds.includes(id)) &&
      rangesOverlap({ startDate: t.startDate, endDate: t.dueDate }, { startDate: start, endDate: end })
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

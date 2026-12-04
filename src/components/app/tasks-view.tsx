"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarRange, LayoutGrid, List, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import type { Task, TaskStatus } from "@/lib/types";
import type { ProjectBundle } from "@/server/services/projects";
import { TASK_STATUS_META, TASK_STATUSES } from "@/lib/constants";
import { formatDate, isOverdue, relativeDayLabel } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/controls";
import { PresenceAvatar } from "@/components/app/presence-avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { PriorityBadge, TaskStatusBadge } from "@/components/app/status-badges";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TaskForm } from "@/components/app/task-form";
import { TaskDetailDialog } from "@/components/app/task-detail";
import { setTaskStatusAction } from "@/server/actions/projects";
import { enqueueChange } from "@/lib/offline-queue";
import { cn } from "@/lib/utils";

const BOARD_STATUSES: TaskStatus[] = [...TASK_STATUSES];

export function TasksView({
  bundle,
  currentUserId,
  initialTaskId,
  initialPhaseId,
  initialBatchId,
}: {
  bundle: ProjectBundle;
  currentUserId: string;
  initialTaskId?: string;
  initialPhaseId?: string;
  initialBatchId?: string;
}) {
  const { project, phases, batches, tasks, members, capabilities } = bundle;
  const router = useRouter();
  const [view, setView] = React.useState<"board" | "list" | "timeline">("board");
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [selectedId, setSelectedId] = React.useState<string | null>(initialTaskId ?? null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editTask, setEditTask] = React.useState<Task | null>(null);
  const [dragging, setDragging] = React.useState<Task | null>(null);
  const [dropTarget, setDropTarget] = React.useState<TaskStatus | null>(null);
  const [offlineStatuses, setOfflineStatuses] = React.useState<Record<string, TaskStatus>>({});
  const displayTasks = tasks.map((task) =>
    offlineStatuses[task.id] ? { ...task, status: offlineStatuses[task.id] } : task
  );

  React.useEffect(() => {
    if (initialTaskId) setSelectedId(initialTaskId);
  }, [initialTaskId]);

  const canCreate = capabilities.includes("task.create");
  const canAssign = capabilities.includes("task.assign");

  const scopePhase = initialPhaseId ? phases.find((p) => p.id === initialPhaseId) : undefined;
  const scopeBatch = initialBatchId ? batches.find((b) => b.id === initialBatchId) : undefined;

  const filtered = displayTasks.filter((task) => {
    if (initialPhaseId && task.phaseId !== initialPhaseId) return false;
    if (initialBatchId && task.batchId !== initialBatchId) return false;
    if (statusFilter !== "all" && task.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (!task.title.toLowerCase().includes(q) && !task.description.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const selectedTask = displayTasks.find((t) => t.id === selectedId) ?? null;

  async function moveTask(task: Task, status: TaskStatus) {
    if (status === task.status) return;
    if (status === "blocked") {
      toast.info("Open the task and explain what is blocking it.");
      setSelectedId(task.id);
      return;
    }
    if (status === "submitted" || status === "approved" || status === "changes_requested") {
      toast.info("Use “Submit for review” or a review decision to move work into these statuses.");
      return;
    }
    if (status === "cancelled" && !canAssign) {
      toast.error("Only leads, reviewers, managers or the owner can cancel a task.");
      return;
    }
    if (!navigator.onLine) {
      setOfflineStatuses((current) => ({ ...current, [task.id]: status }));
      enqueueChange({ kind: "task.status", projectId: project.id, taskId: task.id, status });
      toast.success(`“${task.title}” queued offline. It uploads when you reconnect.`);
      return;
    }
    const result = await setTaskStatusAction(project.id, task.id, { status });
    if (result.ok) {
      setOfflineStatuses((current) => {
        const next = { ...current };
        delete next[task.id];
        return next;
      });
      toast.success(`“${task.title}” moved to ${TASK_STATUS_META[status].label.toLowerCase()}.`);
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  function onDragStart(event: React.DragEvent, task: Task) {
    setDragging(task);
    event.dataTransfer.setData("text/plain", task.id);
    event.dataTransfer.effectAllowed = "move";
  }

  function onDrop(event: React.DragEvent, status: TaskStatus) {
    event.preventDefault();
    setDropTarget(null);
    const task = dragging ?? displayTasks.find((t) => t.id === event.dataTransfer.getData("text/plain"));
    setDragging(null);
    if (task) void moveTask(task, status);
  }

  const clearScope = scopePhase || scopeBatch;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks…"
            className="h-8 pl-8 text-[12px]"
            aria-label="Search tasks"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-8 w-[150px] text-[12px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {TASK_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {TASK_STATUS_META[status].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex rounded-[4px] border border-border bg-card p-0.5">
          <button
            type="button"
            onClick={() => setView("board")}
            className={cn("flex h-7 items-center gap-1 rounded-[3px] px-2 text-[11px] font-medium", view === "board" ? "bg-muted text-foreground" : "text-muted-foreground")}
            aria-pressed={view === "board"}
          >
            <LayoutGrid className="size-3.5" /> Board
          </button>
          <button
            type="button"
            onClick={() => setView("list")}
            className={cn("flex h-7 items-center gap-1 rounded-[3px] px-2 text-[11px] font-medium", view === "list" ? "bg-muted text-foreground" : "text-muted-foreground")}
            aria-pressed={view === "list"}
          >
            <List className="size-3.5" /> List
          </button>
          <button
            type="button"
            onClick={() => setView("timeline")}
            className={cn("flex h-7 items-center gap-1 rounded-[3px] px-2 text-[11px] font-medium", view === "timeline" ? "bg-muted text-foreground" : "text-muted-foreground")}
            aria-pressed={view === "timeline"}
          >
            <CalendarRange className="size-3.5" /> Timeline
          </button>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {clearScope && (
            <Link
              href={`/app/projects/${project.id}?tab=tasks`}
              className="inline-flex h-8 items-center gap-1 rounded-[3px] border border-border bg-card px-2 text-[11px] hover:border-primary/40"
            >
              {scopeBatch ? `${project.hierarchyLabels.level2}: ${scopeBatch.title}` : `${project.hierarchyLabels.level1}: ${scopePhase?.title}`}
              <X className="size-3" />
            </Link>
          )}
          {canCreate && (
            <Button size="sm" onClick={() => setCreateOpen(true)} disabled={phases.length === 0 || batches.length === 0}>
              <Plus /> New task
            </Button>
          )}
        </div>
      </div>

      {phases.length === 0 || batches.length === 0 ? (
        <EmptyState
          title="Structure needed first"
          description={`Create at least one ${project.hierarchyLabels.level1.toLowerCase()} and ${project.hierarchyLabels.level2.toLowerCase()} in the Plan tab before adding tasks.`}
          action={
            <Button variant="outline" asChild>
              <Link href={`/app/projects/${project.id}?tab=plan`}>Go to plan</Link>
            </Button>
          }
        />
      ) : view === "board" ? (
        <div className="flex gap-2.5 overflow-x-auto pb-3">
          {BOARD_STATUSES.map((status) => {
            const columnTasks = filtered.filter((t) => t.status === status);
            const meta = TASK_STATUS_META[status];
            return (
              <div
                key={status}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTarget(status);
                }}
                onDragLeave={() => setDropTarget((prev) => (prev === status ? null : prev))}
                onDrop={(e) => onDrop(e, status)}
                className={cn(
                  "flex w-[260px] shrink-0 flex-col rounded-lg border bg-muted/20",
                  dropTarget === status ? "border-primary/50 bg-primary/[0.04]" : "border-border"
                )}
              >
                <div className="flex items-center justify-between border-b border-border/70 px-2.5 py-2">
                  <div className="flex items-center gap-1.5">
                    <span className={cn("size-2 rounded-full", meta.dot)} />
                    <span className="text-[12px] font-semibold">{meta.label}</span>
                  </div>
                  <span className="text-[10px] tabular-nums text-muted-foreground">{columnTasks.length}</span>
                </div>
                <div className="flex-1 space-y-2 p-2">
                  {columnTasks.map((task) => (
                    <article
                      key={task.id}
                      draggable={capabilities.includes("task.edit") && task.status !== "approved"}
                      onDragStart={(e) => onDragStart(e, task)}
                      onDragEnd={() => setDragging(null)}
                      className={cn(
                        "cursor-pointer rounded-[4px] border border-border bg-card p-2.5 shadow-sm transition-colors hover:border-primary/40",
                        dragging?.id === task.id && "opacity-50"
                      )}
                      onClick={() => setSelectedId(task.id)}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <p className="line-clamp-2 text-[12.5px] font-medium leading-snug">{task.title}</p>
                        {task.dueDate && isOverdue(task.dueDate, task.status) && (
                          <span className="mt-0.5 shrink-0 rounded-[2px] bg-red-500/10 px-1 py-0.5 text-[9px] font-semibold text-red-600 dark:text-red-300">
                            late
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <PriorityBadge priority={task.priority} />
                        <span className="text-[10px] text-muted-foreground">{formatDate(task.dueDate, "MMM d")}</span>
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <Progress value={task.progress} className="mr-2 flex-1" />
                        <div className="flex -space-x-1">
                          {task.assigneeIds.slice(0, 3).map((id) => {
                            const member = members.find((m) => m.userId === id)?.user;
                            return member ? <PresenceAvatar key={id} userId={id} name={member.name} src={member.avatarUrl} size={18} /> : null;
                          })}
                          {task.assigneeIds.length > 3 && (
                            <span className="flex size-[18px] items-center justify-center rounded-full border border-border bg-muted text-[8px] font-semibold">
                              +{task.assigneeIds.length - 3}
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                  {columnTasks.length === 0 && (
                    <p className="rounded-[3px] border border-dashed border-border px-2 py-4 text-center text-[10px] text-muted-foreground">
                      Drop tasks here
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : view === "timeline" ? (
        <TaskTimeline tasks={filtered} onSelect={setSelectedId} />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Task</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Assignees</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead className="w-[140px]">Progress</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((task) => (
                <TableRow key={task.id} className="cursor-pointer" onClick={() => setSelectedId(task.id)}>
                  <TableCell>
                    <p className="max-w-[320px] truncate text-[13px] font-medium">{task.title}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {phases.find((p) => p.id === task.phaseId)?.title} · {batches.find((b) => b.id === task.batchId)?.title}
                    </p>
                  </TableCell>
                  <TableCell>
                    <TaskStatusBadge status={task.status} />
                  </TableCell>
                  <TableCell>
                    <PriorityBadge priority={task.priority} />
                  </TableCell>
                  <TableCell>
                    <div className="flex -space-x-1.5">
                      {task.assigneeIds.slice(0, 4).map((id) => {
                        const member = members.find((m) => m.userId === id)?.user;
                        return member ? <PresenceAvatar key={id} userId={id} name={member.name} src={member.avatarUrl} size={22} /> : null;
                      })}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-[11px] text-muted-foreground">{relativeDayLabel(task.dueDate)}</span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Progress value={task.progress} className="w-16" />
                      <span className="text-[10px] tabular-nums text-muted-foreground">{task.progress}%</span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {filtered.length === 0 && (
            <p className="py-8 text-center text-[12px] text-muted-foreground">No tasks match the current filters.</p>
          )}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>New task</DialogTitle>
            <DialogDescription>
              Tasks are created as backlog. Assignees are notified; scheduling conflicts are flagged, never blocked.
            </DialogDescription>
          </DialogHeader>
          <TaskForm
            project={project}
            phases={phases}
            batches={batches}
            tasks={tasks}
            members={members}
            defaultPhaseId={initialPhaseId}
            defaultBatchId={initialBatchId}
            onSaved={(id) => {
              setCreateOpen(false);
              setSelectedId(id);
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editTask)} onOpenChange={(open) => !open && setEditTask(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit task</DialogTitle>
            <DialogDescription>Update details, assignees, dates or checklist.</DialogDescription>
          </DialogHeader>
          {editTask && (
            <TaskForm
              project={project}
              phases={phases}
              batches={batches}
              tasks={tasks}
              members={members}
              initial={editTask}
              onSaved={(id) => {
                setEditTask(null);
                setSelectedId(id);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <TaskDetailDialog
        open={Boolean(selectedTask)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        project={project}
        task={selectedTask}
        members={members}
        capabilities={capabilities}
        currentUserId={currentUserId}
        onEdit={(task) => {
          setSelectedId(null);
          setEditTask(task);
        }}
      />
    </div>
  );
}

const DAY_MS = 86_400_000;

function dayDiff(a: string, b: string): number {
  const start = new Date(a.slice(0, 10)).getTime();
  const end = new Date(b.slice(0, 10)).getTime();
  return Math.round((end - start) / DAY_MS);
}

function TaskTimeline({ tasks, onSelect }: { tasks: Task[]; onSelect: (id: string) => void }) {
  const dated = tasks
    .filter((task) => task.startDate && task.dueDate)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (dated.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-[12px] text-muted-foreground">
        No dated tasks yet. Set a start and due date on a task to see it on the timeline.
      </div>
    );
  }
  const minDate = dated.reduce((min, task) => (task.startDate < min ? task.startDate : min), dated[0].startDate);
  const maxDate = dated.reduce((max, task) => (task.dueDate > max ? task.dueDate : max), dated[0].dueDate);
  const spanDays = Math.min(365, Math.max(1, dayDiff(minDate, maxDate) + 1));
  const dayWidth = 16;
  const todayOffset = dayDiff(minDate, new Date().toISOString());
  const todayX = todayOffset >= 0 && todayOffset <= spanDays ? todayOffset * dayWidth : null;

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <div style={{ minWidth: 260 + spanDays * dayWidth }}>
        <div className="grid grid-cols-[260px_1fr] border-b border-border bg-muted/30">
          <div className="px-3 py-2 text-[11px] font-semibold text-muted-foreground">Task</div>
          <div className="relative flex items-center gap-1 px-2 py-2">
            {Array.from({ length: spanDays }).map((_, index) => {
              const date = new Date(new Date(minDate).getTime() + index * DAY_MS);
              const isMonthStart = date.getUTCDate() === 1 || index === 0;
              return (
                <span key={index} style={{ width: dayWidth }} className="shrink-0 text-[9px] text-muted-foreground">
                  {isMonthStart ? date.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" }) : ""}
                </span>
              );
            })}
            {todayX !== null && <span className="absolute inset-y-0 w-px bg-primary/60" style={{ left: todayX }} />}
          </div>
        </div>
        {dated.map((task) => {
          const offset = Math.max(0, dayDiff(minDate, task.startDate));
          const duration = Math.max(1, dayDiff(task.startDate, task.dueDate) + 1);
          const left = Math.min(offset, spanDays - 1) * dayWidth;
          const width = Math.min(duration, spanDays - offset) * dayWidth;
          const meta = TASK_STATUS_META[task.status];
          return (
            <button
              key={task.id}
              type="button"
              onClick={() => onSelect(task.id)}
              className="grid w-full grid-cols-[260px_1fr] items-center border-b border-border/60 text-left hover:bg-muted/30"
            >
              <span className="min-w-0 px-3 py-2">
                <span className="block truncate text-[12px] font-medium">{task.title}</span>
                <span className="block text-[10px] text-muted-foreground">
                  {formatDate(task.startDate, "MMM d")} → {formatDate(task.dueDate, "MMM d")} · {meta.label}
                </span>
              </span>
              <span className="relative h-9">
                <span
                  className={cn("absolute top-2.5 h-4 rounded-full opacity-80", meta.dot)}
                  style={{ left, width }}
                  title={`${task.title}: ${meta.label}`}
                />
              </span>
            </button>
          );
        })}
      </div>
      <p className="px-3 py-2 text-[10px] text-muted-foreground">
        Timeline is calculated from task start and due dates. Click a bar to open the task and use the same status,
        review and assignment actions as the board.
      </p>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, ChevronUp, GitBranch, Layers, ListTree, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Batch, Phase } from "@/lib/types";
import type { ProjectBundle } from "@/server/services/projects";
import { containerProgress } from "@/lib/scheduling";
import { formatDate, timeAgo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PriorityBadge, TaskStatusBadge, WorkStatusBadge } from "@/components/app/status-badges";
import { StructureDialog } from "@/components/app/structure-dialog";
import { TaskForm } from "@/components/app/task-form";
import { OrganogramView } from "@/components/app/organogram-view";
import { EmptyState } from "@/components/ui/empty-state";
import { deleteBatchAction, deletePhaseAction, reorderUnitsAction } from "@/server/actions/projects";
import { ScheduleWindow } from "@/components/app/countdown";

type MemberWithUser = ProjectBundle["members"][number];

export function PlanView({
  bundle,
  canManage,
}: {
  bundle: ProjectBundle;
  canManage: boolean;
}) {
  const { project, phases, batches, tasks, members, capabilities } = bundle;
  const router = useRouter();

  const [phaseDialog, setPhaseDialog] = React.useState<{ open: boolean; item?: Phase | null }>({ open: false });
  const [batchDialog, setBatchDialog] = React.useState<{ open: boolean; item?: Batch | null; parentPhase?: Phase | null }>({
    open: false,
  });
  const [deleting, setDeleting] = React.useState<{ kind: "phase" | "batch"; id: string; title: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [drag, setDrag] = React.useState<{ kind: "phase" | "batch"; id: string; parentId?: string } | null>(null);
  const [dragOver, setDragOver] = React.useState<string | null>(null);
  const [view, setView] = React.useState<"outline" | "organogram">("outline");
  const [taskDialog, setTaskDialog] = React.useState<{ phase: Phase; batch: Batch } | null>(null);

  async function reorder(kind: "phase" | "batch", ids: string[], from: number, to: number, parentId?: string) {
    if (to < 0 || to >= ids.length || from === to) return;
    const next = [...ids];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    const result = await reorderUnitsAction(project.id, kind, next, parentId);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("Order updated.");
      router.refresh();
    }
  }

  const sortedPhases = [...phases].sort((a, b) => a.order - b.order || a.startDate.localeCompare(b.startDate));

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    const result =
      deleting.kind === "phase"
        ? await deletePhaseAction(project.id, deleting.id)
        : await deleteBatchAction(project.id, deleting.id);
    setBusy(false);
    if (result.ok) {
      toast.success(result.message ?? "Deleted.");
      setDeleting(null);
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  const canDelete = capabilities.includes("structure.manage");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold">Work structure</h2>
          <p className="text-[12px] text-muted-foreground">
            {project.hierarchyLabels.level1} → {project.hierarchyLabels.level2} → Task. Three levels, always.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-[4px] border border-border bg-muted/60 p-0.5">
            <Button
              size="sm"
              variant={view === "outline" ? "secondary" : "ghost"}
              onClick={() => setView("outline")}
              aria-pressed={view === "outline"}
            >
              <ListTree /> Indented
            </Button>
            <Button
              size="sm"
              variant={view === "organogram" ? "secondary" : "ghost"}
              onClick={() => setView("organogram")}
              aria-pressed={view === "organogram"}
            >
              <GitBranch /> Organogram
            </Button>
          </div>
          {canManage && (
            <>
              <Button size="sm" variant="outline" onClick={() => setPhaseDialog({ open: true, item: null })}>
                <Plus /> {project.hierarchyLabels.level1}
              </Button>
              <Button
                size="sm"
                disabled={sortedPhases.length === 0}
                onClick={() => setBatchDialog({ open: true, item: null, parentPhase: sortedPhases[0] ?? null })}
              >
                <Plus /> {project.hierarchyLabels.level2}
              </Button>
            </>
          )}
        </div>
      </div>

      {view === "organogram" ? (
        <OrganogramView bundle={bundle} />
      ) : sortedPhases.length === 0 ? (
        <EmptyState
          icon={<Layers className="size-5" />}
          title={`No ${project.hierarchyLabels.level1.toLowerCase()}s yet`}
          description={`A project is planned as ${project.hierarchyLabels.level1}s containing ${project.hierarchyLabels.level2}es containing tasks. Start with the first ${project.hierarchyLabels.level1.toLowerCase()}.`}
          action={
            canManage ? (
              <Button onClick={() => setPhaseDialog({ open: true, item: null })}>
                <Plus /> Create {project.hierarchyLabels.level1.toLowerCase()}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {sortedPhases.map((phase, phaseIndex) => {
            const phaseBatches = batches
              .filter((b) => b.phaseId === phase.id)
              .sort((a, b) => a.order - b.order || a.startDate.localeCompare(b.startDate));
            const phaseTaskList = tasks.filter((t) => t.phaseId === phase.id);
            const progress = containerProgress(phaseTaskList);
            const responsible = members.find((m) => m.userId === phase.responsibleId)?.user;

            return (
              <Card
                key={phase.id}
                draggable={canManage}
                onDragStart={() => setDrag({ kind: "phase", id: phase.id })}
                onDragEnd={() => {
                  setDrag(null);
                  setDragOver(null);
                }}
                onDragOver={(event) => {
                  if (drag?.kind !== "phase" || drag.id === phase.id) return;
                  event.preventDefault();
                  setDragOver(phase.id);
                }}
                onDragLeave={() => setDragOver((current) => (current === phase.id ? null : current))}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragOver(null);
                  if (drag?.kind !== "phase" || drag.id === phase.id) return;
                  const ids = sortedPhases.map((p) => p.id);
                  void reorder("phase", ids, ids.indexOf(drag.id), ids.indexOf(phase.id));
                  setDrag(null);
                }}
                className={dragOver === phase.id ? "border-primary ring-2 ring-primary/20" : undefined}
              >
                <CardHeader className="gap-2 border-b border-border/70 pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-[3px] bg-muted px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {project.hierarchyLabels.level1} {phaseIndex + 1}
                        </span>
                        <CardTitle className="text-[14px]">{phase.title}</CardTitle>
                        <WorkStatusBadge status={phase.status} />
                        <PriorityBadge priority={phase.priority} />
                        {phase.parallel && <span className="text-[10px] text-sky-600 dark:text-sky-300">parallel</span>}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDate(phase.startDate, "MMM d, HH:mm")} – {formatDate(phase.endDate, "MMM d, HH:mm")}
                        {responsible ? ` · ${responsible.name}` : ""} · {phaseBatches.length}{" "}
                        {project.hierarchyLabels.level2.toLowerCase()}
                        {phaseBatches.length === 1 ? "" : "es"} · {phaseTaskList.length} tasks
                      </p>
                      <ScheduleWindow start={phase.startDate} end={phase.endDate} />
                      {phase.description && <p className="text-[12px] text-muted-foreground">{phase.description}</p>}
                    </div>
                    <div className="flex items-center gap-1">
                      {canManage && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={phaseIndex === 0}
                            aria-label="Move phase up"
                            onClick={() =>
                              reorder("phase", sortedPhases.map((p) => p.id), phaseIndex, phaseIndex - 1)
                            }
                          >
                            <ChevronUp />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={phaseIndex === sortedPhases.length - 1}
                            aria-label="Move phase down"
                            onClick={() =>
                              reorder("phase", sortedPhases.map((p) => p.id), phaseIndex, phaseIndex + 1)
                            }
                          >
                            <ChevronDown />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Add ${project.hierarchyLabels.level2.toLowerCase()}`}
                            onClick={() => setBatchDialog({ open: true, item: null, parentPhase: phase })}
                          >
                            <Plus />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Edit phase"
                            onClick={() => setPhaseDialog({ open: true, item: phase })}
                          >
                            <Pencil />
                          </Button>
                        </>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Delete phase"
                          onClick={() => setDeleting({ kind: "phase", id: phase.id, title: phase.title })}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Progress value={progress} className="max-w-xs" />
                    <span className="text-[10px] text-muted-foreground">{progress}% of tasks approved</span>
                  </div>
                </CardHeader>
                <CardContent className="pt-3">
                  {phaseBatches.length === 0 ? (
                    <p className="py-2 text-[12px] text-muted-foreground">
                      No {project.hierarchyLabels.level2.toLowerCase()}es in this {project.hierarchyLabels.level1.toLowerCase()} yet.
                      {canManage ? " Add one to start creating tasks." : ""}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {phaseBatches.map((batch, batchIndex) => {
                        const batchTaskList = tasks.filter((t) => t.batchId === batch.id);
                        const approved = batchTaskList.filter((t) => t.status === "approved").length;
                        const batchProgress = containerProgress(batchTaskList);
                        return (
                          <li
                            key={batch.id}
                            draggable={canManage}
                            onDragStart={() => setDrag({ kind: "batch", id: batch.id, parentId: phase.id })}
                            onDragEnd={() => {
                              setDrag(null);
                              setDragOver(null);
                            }}
                            onDragOver={(event) => {
                              if (drag?.kind !== "batch" || drag.parentId !== phase.id || drag.id === batch.id) return;
                              event.preventDefault();
                              event.stopPropagation();
                              setDragOver(batch.id);
                            }}
                            onDrop={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              setDragOver(null);
                              if (drag?.kind !== "batch" || drag.parentId !== phase.id || drag.id === batch.id) return;
                              const ids = phaseBatches.map((b) => b.id);
                              void reorder("batch", ids, ids.indexOf(drag.id), ids.indexOf(batch.id), phase.id);
                              setDrag(null);
                            }}
                            className={`rounded-[4px] border bg-muted/20 p-2.5 ${dragOver === batch.id ? "border-primary ring-2 ring-primary/20" : "border-border/80"}`}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="rounded-[3px] bg-muted px-1 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                                {project.hierarchyLabels.level2} {batchIndex + 1}
                              </span>
                              <span className="text-[13px] font-medium">{batch.title}</span>
                              <WorkStatusBadge status={batch.status} />
                              <ScheduleWindow start={batch.startDate} end={batch.endDate} />
                              <span className="text-[11px] text-muted-foreground">
                                {formatDate(batch.startDate, "MMM d, HH:mm")} – {formatDate(batch.endDate, "MMM d, HH:mm")}
                              </span>
                              <span className="ml-auto text-[11px] text-muted-foreground">
                                {approved}/{batchTaskList.length} approved
                              </span>
                              <div className="flex items-center gap-0.5">
                                {canManage && (
                                  <>
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      disabled={batchIndex === 0}
                                      aria-label="Move batch up"
                                      onClick={() =>
                                        reorder("batch", phaseBatches.map((b) => b.id), batchIndex, batchIndex - 1, phase.id)
                                      }
                                    >
                                      <ChevronUp />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      disabled={batchIndex === phaseBatches.length - 1}
                                      aria-label="Move batch down"
                                      onClick={() =>
                                        reorder("batch", phaseBatches.map((b) => b.id), batchIndex, batchIndex + 1, phase.id)
                                      }
                                    >
                                      <ChevronDown />
                                    </Button>
                                  </>
                                )}
                                {capabilities.includes("task.create") && (
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`Add task to ${batch.title}`}
                                    onClick={() => setTaskDialog({ phase, batch })}
                                  >
                                    <Plus />
                                  </Button>
                                )}
                                <Button variant="ghost" size="icon-sm" asChild aria-label="View tasks">
                                  <Link href={`/app/projects/${project.id}?tab=tasks&phase=${phase.id}&batch=${batch.id}`}>
                                    <ChevronRight />
                                  </Link>
                                </Button>
                                {canManage && (
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label="Edit batch"
                                    onClick={() => setBatchDialog({ open: true, item: batch, parentPhase: phase })}
                                  >
                                    <Pencil />
                                  </Button>
                                )}
                                {canDelete && (
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label="Delete batch"
                                    onClick={() => setDeleting({ kind: "batch", id: batch.id, title: batch.title })}
                                  >
                                    <Trash2 />
                                  </Button>
                                )}
                              </div>
                            </div>
                            {batchTaskList.length > 0 && (
                              <>
                                <Progress className="mt-2" value={batchProgress} />
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {batchTaskList.slice(0, 6).map((task, taskIndex) => (
                                    <Link
                                      key={task.id}
                                      href={`/app/projects/${project.id}?tab=tasks&task=${task.id}`}
                                      className="inline-flex max-w-full items-center gap-1.5 rounded-[3px] border border-border bg-card px-1.5 py-0.5 text-[10px] hover:border-primary/40"
                                      title={task.title}
                                    >
                                      <span className={`size-1.5 rounded-full ${task.status === "approved" ? "bg-emerald-500" : task.status === "in_progress" ? "bg-primary" : task.status === "blocked" ? "bg-red-500" : "bg-muted-foreground/50"}`} />
                                      <span className="font-medium text-muted-foreground">Task {taskIndex + 1}</span>
                                      <span className="max-w-[160px] truncate">{task.title}</span>
                                    </Link>
                                  ))}
                                  {batchTaskList.length > 6 && (
                                    <span className="text-[10px] text-muted-foreground">+{batchTaskList.length - 6} more</span>
                                  )}
                                </div>
                              </>
                            )}
                            {batchTaskList.length === 0 && (
                              <p className="mt-1.5 text-[11px] text-muted-foreground">
                                No tasks yet — open this {project.hierarchyLabels.level2.toLowerCase()} from the Tasks tab to add work.
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {phaseTaskList.some((t) => t.status === "submitted") && (
                    <p className="mt-2 flex items-center gap-1 text-[11px] text-violet-600 dark:text-violet-300">
                      <TaskStatusBadge status="submitted" /> work is waiting for review in this{" "}
                      {project.hierarchyLabels.level1.toLowerCase()}.
                    </p>
                  )}
                  <p className="mt-2 text-[10px] text-muted-foreground">Updated {timeAgo(phase.updatedAt)}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <StructureDialog
        open={phaseDialog.open}
        onOpenChange={(open) => setPhaseDialog({ open, item: open ? phaseDialog.item : null })}
        kind="phase"
        project={project}
        item={phaseDialog.item}
        siblings={phases}
        members={members as MemberWithUser[]}
      />
      <StructureDialog
        open={batchDialog.open}
        onOpenChange={(open) => setBatchDialog({ open, item: open ? batchDialog.item : null, parentPhase: batchDialog.parentPhase })}
        kind="batch"
        project={project}
        parentPhase={batchDialog.parentPhase ?? null}
        item={batchDialog.item}
        siblings={batchDialog.parentPhase ? batches.filter((b) => b.phaseId === batchDialog.parentPhase!.id) : batches}
        members={members as MemberWithUser[]}
      />

      <Dialog open={Boolean(taskDialog)} onOpenChange={(open) => !open && setTaskDialog(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>New task</DialogTitle>
            <DialogDescription>
              {taskDialog
                ? `Added under ${taskDialog.batch.title} in ${taskDialog.phase.title}. The window must stay inside the batch.`
                : "Tasks are created as backlog."}
            </DialogDescription>
          </DialogHeader>
          {taskDialog && (
            <TaskForm
              project={project}
              phases={phases}
              batches={batches}
              tasks={tasks}
              members={members as MemberWithUser[]}
              defaultPhaseId={taskDialog.phase.id}
              defaultBatchId={taskDialog.batch.id}
              onSaved={() => {
                setTaskDialog(null);
                router.refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{deleting?.title}”?</DialogTitle>
            <DialogDescription>
              {deleting?.kind === "phase"
                ? `This removes the ${project.hierarchyLabels.level1.toLowerCase()} and everything inside it.`
                : `This removes the ${project.hierarchyLabels.level2.toLowerCase()}.`}{" "}
              Items that already contain tasks cannot be deleted until those tasks are moved or removed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} loading={busy}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

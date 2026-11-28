"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Layers, Pencil, Plus, Trash2 } from "lucide-react";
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
import { EmptyState } from "@/components/ui/empty-state";
import { deleteBatchAction, deletePhaseAction } from "@/server/actions/projects";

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
        {canManage && (
          <div className="flex gap-2">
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
          </div>
        )}
      </div>

      {sortedPhases.length === 0 ? (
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
          {sortedPhases.map((phase) => {
            const phaseBatches = batches
              .filter((b) => b.phaseId === phase.id)
              .sort((a, b) => a.order - b.order || a.startDate.localeCompare(b.startDate));
            const phaseTaskList = tasks.filter((t) => t.phaseId === phase.id);
            const progress = containerProgress(phaseTaskList);
            const responsible = members.find((m) => m.userId === phase.responsibleId)?.user;

            return (
              <Card key={phase.id}>
                <CardHeader className="gap-2 border-b border-border/70 pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-[14px]">{phase.title}</CardTitle>
                        <WorkStatusBadge status={phase.status} />
                        <PriorityBadge priority={phase.priority} />
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDate(phase.startDate, "MMM d")} – {formatDate(phase.endDate, "MMM d, yyyy")}
                        {responsible ? ` · ${responsible.name}` : ""} · {phaseBatches.length}{" "}
                        {project.hierarchyLabels.level2.toLowerCase()}
                        {phaseBatches.length === 1 ? "" : "es"} · {phaseTaskList.length} tasks
                      </p>
                      {phase.description && <p className="text-[12px] text-muted-foreground">{phase.description}</p>}
                    </div>
                    <div className="flex items-center gap-1">
                      {canManage && (
                        <>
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
                      {phaseBatches.map((batch) => {
                        const batchTaskList = tasks.filter((t) => t.batchId === batch.id);
                        const approved = batchTaskList.filter((t) => t.status === "approved").length;
                        const batchProgress = containerProgress(batchTaskList);
                        return (
                          <li key={batch.id} className="rounded-[4px] border border-border/80 bg-muted/20 p-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="text-[13px] font-medium">{batch.title}</span>
                              <WorkStatusBadge status={batch.status} />
                              <span className="text-[11px] text-muted-foreground">
                                {formatDate(batch.startDate, "MMM d")} – {formatDate(batch.endDate, "MMM d")}
                              </span>
                              <span className="ml-auto text-[11px] text-muted-foreground">
                                {approved}/{batchTaskList.length} approved
                              </span>
                              <div className="flex items-center gap-0.5">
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
                                  {batchTaskList.slice(0, 6).map((task) => (
                                    <Link
                                      key={task.id}
                                      href={`/app/projects/${project.id}?tab=tasks&task=${task.id}`}
                                      className="inline-flex max-w-full items-center gap-1.5 rounded-[3px] border border-border bg-card px-1.5 py-0.5 text-[10px] hover:border-primary/40"
                                      title={task.title}
                                    >
                                      <span className={`size-1.5 rounded-full ${task.status === "approved" ? "bg-emerald-500" : task.status === "in_progress" ? "bg-primary" : task.status === "blocked" ? "bg-red-500" : "bg-muted-foreground/50"}`} />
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

"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, CheckCircle2, MoreHorizontal, PauseCircle, Pencil, PlayCircle, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import type { Project, ProjectRole, ProjectStatus } from "@/lib/types";
import { PROJECT_STATUS_META } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/alert";
import {
  activateProjectAction,
  deleteProjectAction,
  setProjectStatusAction,
} from "@/server/actions/projects";
import { ProjectStatusBadge, RoleBadge } from "@/components/app/status-badges";

export function ProjectHeader({
  project,
  role,
  canActivate,
  canDelete,
  canStatus,
  canEditSettings,
}: {
  project: Project;
  role: ProjectRole;
  canEdit: boolean;
  canActivate: boolean;
  canDelete: boolean;
  canStatus: boolean;
  canEditSettings: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [confirmTitle, setConfirmTitle] = React.useState("");

  async function activate() {
    setBusy("activate");
    const result = await activateProjectAction(project.id);
    setBusy(null);
    if (result.ok) {
      toast.success(result.message ?? "Project activated.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function changeStatus(status: "planned" | "on_hold" | "completed" | "cancelled" | "archived") {
    setBusy(status);
    const result = await setProjectStatusAction(project.id, status);
    setBusy(null);
    if (result.ok) {
      toast.success(result.message ?? "Project status updated.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function remove() {
    if (confirmTitle.trim() !== project.title.trim()) {
      toast.error("Type the project title exactly to confirm deletion.");
      return;
    }
    setBusy("delete");
    const result = await deleteProjectAction(project.id, confirmTitle.trim());
    setBusy(null);
    if (result.ok) {
      toast.success("Project deleted.");
      router.push("/app/projects");
    } else {
      toast.error(result.error);
    }
  }

  const draftLike = project.status === "draft" || project.status === "planned";

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {project.logoDataUrl ? (
            <img
              src={project.logoDataUrl}
              alt={`${project.title} logo`}
              width={52}
              height={52}
              className="mt-0.5 size-[52px] shrink-0 rounded-lg border border-border object-cover"
            />
          ) : (
            <div
              className="mt-0.5 grid size-[52px] shrink-0 place-items-center rounded-lg border border-border text-[15px] font-semibold text-white"
              style={{ backgroundColor: project.accentColor }}
              aria-hidden
            >
              {project.title.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <ProjectStatusBadge status={project.status} />
              <RoleBadge role={role} />
              <span className="text-[11px] text-muted-foreground">{project.category}</span>
              <span className="text-[11px] capitalize text-muted-foreground">{project.priority} priority</span>
              <span className="rounded-[3px] border border-border px-1.5 py-0.5 text-[10px] capitalize text-muted-foreground">
                {project.methodology ?? "hybrid"}
              </span>
            </div>
            <h1 className="page-title break-words">{project.title}</h1>
            <p className="text-[13px] text-muted-foreground">
              {formatDate(project.startDate)} → {formatDate(project.endDate)} · {project.memberCount} member
              {project.memberCount === 1 ? "" : "s"} · {project.timezone}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {draftLike && canActivate && (
            <Button onClick={activate} loading={busy === "activate"}>
              <PlayCircle /> Activate project
            </Button>
          )}
          {canEditSettings && (
            <Button variant="outline" asChild>
              <Link href={`/app/projects/${project.id}?tab=settings`}>
                <Pencil /> Edit
              </Link>
            </Button>
          )}
          {(canStatus || canDelete) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Project actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Project actions</DropdownMenuLabel>
                {canStatus && project.status !== "active" && !draftLike && (
                  <DropdownMenuItem onClick={() => changeStatus("planned")}>
                    <Pencil /> Move back to planned
                  </DropdownMenuItem>
                )}
                {canStatus && project.status === "active" && (
                  <>
                    <DropdownMenuItem onClick={() => changeStatus("on_hold")}>
                      <PauseCircle /> Put on hold
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => changeStatus("completed")}>
                      <CheckCircle2 /> Mark completed
                    </DropdownMenuItem>
                  </>
                )}
                {canStatus && project.status === "on_hold" && (
                  <DropdownMenuItem onClick={() => changeStatus("completed")}>
                    <CheckCircle2 /> Mark completed
                  </DropdownMenuItem>
                )}
                {canStatus && project.status !== "cancelled" && project.status !== "archived" && (
                  <DropdownMenuItem onClick={() => changeStatus("cancelled")}>
                    <XCircle /> Cancel project
                  </DropdownMenuItem>
                )}
                {canStatus && project.status !== "archived" && (
                  <DropdownMenuItem onClick={() => changeStatus("archived")}>
                    <Archive /> Archive project
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:bg-destructive/10 [&_svg]:text-destructive"
                      onSelect={(event) => {
                        event.preventDefault();
                        setDeleteOpen(true);
                      }}
                    >
                      <Trash2 /> Delete project…
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {draftLike && (
        <div className="rounded-lg border border-sky-500/25 bg-sky-500/[0.06] px-4 py-3 text-[13px] text-sky-900 dark:text-sky-200">
          This project is {PROJECT_STATUS_META[project.status].label.toLowerCase()}. It is invisible to non-members and
          excluded from active work tracking until you activate it. Activation confirms the schedule and notifies
          members.
        </div>
      )}

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{project.title}”?</DialogTitle>
            <DialogDescription>
              This permanently removes the project, its phases, batches, tasks, comments, resources and messages. Only
              the project owner can do this. Type the project title to confirm.
            </DialogDescription>
          </DialogHeader>
          <Field label="Project title">
            <Input value={confirmTitle} onChange={(e) => setConfirmTitle(e.target.value)} placeholder={project.title} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={busy === "delete"}>
              Keep project
            </Button>
            <Button variant="destructive" onClick={remove} loading={busy === "delete"}>
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProjectStatusHint status={project.status} />
    </div>
  );
}

function ProjectStatusHint({ status }: { status: ProjectStatus }) {
  if (status !== "archived") return null;
  return (
    <p className="text-[11px] text-muted-foreground">
      Archived projects are read-only. Restore the status to planned or active before making changes.
    </p>
  );
}

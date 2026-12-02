"use client";

import Link from "next/link";
import { GitBranch } from "lucide-react";
import type { ProjectBundle } from "@/server/services/projects";
import { containerProgress } from "@/lib/scheduling";
import { formatDate } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/controls";
import { ScheduleWindow } from "@/components/app/countdown";

const TASK_DOT: Record<string, string> = {
  approved: "bg-emerald-500",
  in_progress: "bg-primary",
  submitted: "bg-violet-500",
  blocked: "bg-red-500",
  ready: "bg-sky-500",
};

function TaskChip({
  href,
  index,
  title,
  status,
  parallel,
}: {
  href: string;
  index: number;
  title: string;
  status: string;
  parallel?: boolean;
}) {
  return (
    <Link
      href={href}
      title={title}
      className="flex max-w-full items-center gap-1.5 rounded-[3px] border border-border bg-card px-1.5 py-0.5 text-[10px] hover:border-primary/40"
    >
      <span className={`size-1.5 shrink-0 rounded-full ${TASK_DOT[status] ?? "bg-muted-foreground/50"}`} />
      <span className="shrink-0 font-medium text-muted-foreground">Task {index + 1}</span>
      <span className="max-w-[140px] truncate">{title}</span>
      {parallel && <span className="shrink-0 text-sky-600 dark:text-sky-300">∥</span>}
    </Link>
  );
}

export function OrganogramView({ bundle }: { bundle: ProjectBundle }) {
  const { project, phases, batches, tasks } = bundle;
  const sortedPhases = [...phases].sort((a, b) => a.order - b.order || a.startDate.localeCompare(b.startDate));
  const overall = containerProgress(tasks);
  const taskHref = (taskId: string) => `/app/projects/${project.id}?tab=tasks&task=${taskId}`;
  const phaseHref = (phaseId: string) => `/app/projects/${project.id}?tab=tasks&phase=${phaseId}`;
  const batchHref = (batchId: string) => `/app/projects/${project.id}?tab=tasks&batch=${batchId}`;

  if (sortedPhases.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-[12px] text-muted-foreground">
          The organogram appears once this project has at least one {project.hierarchyLabels.level1.toLowerCase()}.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="overflow-x-auto pt-5">
        <p className="mb-3 text-[11px] text-muted-foreground">
          Click the project, a {project.hierarchyLabels.level1.toLowerCase()} or a{" "}
          {project.hierarchyLabels.level2.toLowerCase()} to open its tasks; click a task to open it directly.
        </p>
        <div className="min-w-max">
          <Link
            href={`/app/projects/${project.id}?tab=overview`}
            className="mx-auto block w-fit max-w-md rounded-[6px] border-2 border-primary/40 bg-primary/5 px-4 py-3 text-center transition-colors hover:border-primary hover:bg-primary/10"
            title="Open the project overview"
          >
            <p className="flex items-center justify-center gap-1.5 text-[13px] font-semibold">
              <GitBranch className="size-3.5" /> {project.title}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {formatDate(project.startDate, "MMM d, HH:mm")} – {formatDate(project.endDate, "MMM d, HH:mm")} ·{" "}
              {phases.length} {project.hierarchyLabels.level1.toLowerCase()}
              {phases.length === 1 ? "" : "s"} · {tasks.length} tasks
            </p>
            <div className="mx-auto mt-2 flex max-w-[240px] items-center gap-2">
              <Progress value={overall} />
              <span className="text-[10px] text-muted-foreground">{overall}%</span>
            </div>
          </Link>

          <div className="mx-auto h-5 w-px bg-border" />

          <div className="flex items-start gap-4 border-t border-border pt-5">
            {sortedPhases.map((phase, phaseIndex) => {
              const phaseBatches = batches
                .filter((batch) => batch.phaseId === phase.id)
                .sort((a, b) => a.order - b.order || a.startDate.localeCompare(b.startDate));
              const phaseTasks = tasks.filter((task) => task.phaseId === phase.id);
              const phaseProgress = containerProgress(phaseTasks);
              return (
                <div key={phase.id} className="relative w-[270px] shrink-0">
                  <div className="absolute -top-5 left-1/2 h-5 w-px -translate-x-1/2 bg-border" />
                  <Link
                    href={phaseHref(phase.id)}
                    title={`Open the tasks in ${project.hierarchyLabels.level1.toLowerCase()} “${phase.title}”`}
                    className="block rounded-[6px] border border-primary/30 bg-card px-3 py-2 transition-colors hover:border-primary hover:bg-primary/[0.04]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-[3px] bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {project.hierarchyLabels.level1} {phaseIndex + 1}
                      </span>
                      <span className="text-[10px] text-muted-foreground">{phaseProgress}%</span>
                    </div>
                    <p className="mt-1 truncate text-[12.5px] font-medium" title={phase.title}>
                      {phase.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <ScheduleWindow start={phase.startDate} end={phase.endDate} />
                      {phase.parallel && (
                        <span className="rounded-[3px] bg-sky-500/10 px-1 py-0.5 text-[9px] font-medium text-sky-700 dark:text-sky-300">
                          parallel
                        </span>
                      )}
                    </div>
                    <Progress className="mt-2" value={phaseProgress} />
                  </Link>

                  {phaseBatches.length === 0 ? (
                    <p className="mt-2 border-l-2 border-border pl-2 text-[10.5px] text-muted-foreground">
                      No {project.hierarchyLabels.level2.toLowerCase()}es yet.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2 border-l-2 border-border pl-2">
                      {phaseBatches.map((batch, batchIndex) => {
                        const batchTasks = tasks.filter((task) => task.batchId === batch.id);
                        return (
                          <div key={batch.id} className="relative rounded-[5px] border border-border bg-muted/20 px-2 py-1.5">
                            <span className="absolute -left-2 top-3 h-px w-2 bg-border" />
                            <Link
                              href={batchHref(batch.id)}
                              title={`Open the tasks in ${project.hierarchyLabels.level2.toLowerCase()} “${batch.title}”`}
                              className="flex items-center gap-1.5 rounded-[3px] hover:underline"
                            >
                              <span className="rounded-[3px] bg-muted px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                                {project.hierarchyLabels.level2} {batchIndex + 1}
                              </span>
                              <span className="truncate text-[11px] font-medium" title={batch.title}>
                                {batch.title}
                              </span>
                              {batch.parallel && <span className="text-[10px] text-sky-600 dark:text-sky-300">∥</span>}
                            </Link>
                            <p className="mt-0.5 text-[9.5px] text-muted-foreground">
                              {formatDate(batch.startDate, "MMM d, HH:mm")} – {formatDate(batch.endDate, "MMM d, HH:mm")}
                            </p>
                            {batchTasks.length > 0 ? (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {batchTasks.map((task, taskIndex) => (
                                  <TaskChip
                                    key={task.id}
                                    href={taskHref(task.id)}
                                    index={taskIndex}
                                    title={task.title}
                                    status={task.status}
                                    parallel={task.parallel}
                                  />
                                ))}
                              </div>
                            ) : (
                              <p className="mt-1 text-[9.5px] text-muted-foreground">No tasks yet.</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

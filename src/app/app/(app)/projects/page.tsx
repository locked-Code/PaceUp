import type { Metadata } from "next";
import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getProjectSummaries } from "@/server/services/projects";
import type { ProjectStatus } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/controls";
import { ProjectStatusBadge } from "@/components/app/status-badges";
import { JoinScanner } from "@/components/app/join-scanner";
import { JoinCodeEntry } from "@/components/app/join-code-entry";
import { cn, formatDate, formatMoney } from "@/lib/utils";
import { PROJECT_STATUS_META } from "@/lib/constants";

export const metadata: Metadata = { title: "Projects" };

const FILTERS: { key: string; label: string; statuses?: ProjectStatus[] }[] = [
  { key: "all", label: "All" },
  { key: "active", label: "Active", statuses: ["active"] },
  { key: "draft", label: "Draft & planned", statuses: ["draft", "planned"] },
  { key: "attention", label: "On hold", statuses: ["on_hold"] },
  { key: "completed", label: "Completed", statuses: ["completed"] },
  { key: "cancelled", label: "Cancelled", statuses: ["cancelled"] },
  { key: "archived", label: "Archived", statuses: ["archived"] },
];

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await requireUser();
  const { status: statusParam } = await searchParams;
  const active = FILTERS.find((f) => f.key === statusParam) ?? FILTERS[0];
  const summaries = await getProjectSummaries(user.id);
  const filtered = active.statuses
    ? summaries.filter((s) => active.statuses!.includes(s.project.status))
    : summaries;

  const counts = new Map<string, number>();
  for (const filter of FILTERS) {
    counts.set(
      filter.key,
      filter.statuses ? summaries.filter((s) => filter.statuses!.includes(s.project.status)).length : summaries.length
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Projects"
        description="Every project you are an active member of. Draft projects stay invisible to work tracking until activated."
        actions={
          <div className="flex flex-wrap gap-2">
            <JoinScanner />
            <JoinCodeEntry className="hidden sm:inline-flex" />
            <Button asChild>
              <Link href="/app/projects/new">
                <Plus /> New project
              </Link>
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter projects by status">
        {FILTERS.map((filter) => (
          <Link
            key={filter.key}
            href={filter.key === "all" ? "/app/projects" : `/app/projects?status=${filter.key}`}
            role="tab"
            aria-selected={active.key === filter.key}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-[4px] border px-2.5 text-[12px] font-medium transition-colors",
              active.key === filter.key
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            {filter.label}
            <span className="rounded-[3px] bg-muted px-1 text-[10px] tabular-nums text-muted-foreground">
              {counts.get(filter.key) ?? 0}
            </span>
          </Link>
        ))}
      </div>

      {summaries.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="size-5" />}
          title="No projects yet"
          description="Create a project with objectives, a schedule and three-level work structure. Members only see it after you invite them and activate the project."
          action={
            <Button asChild>
              <Link href="/app/projects/new">Create your first project</Link>
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState title={`No ${active.label.toLowerCase()} projects`} description="Try another filter." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map(({ project, role, progress, totalTasks, approvedTasks, overdueTasks }) => (
            <Link key={project.id} href={`/app/projects/${project.id}`} className="group">
              <Card className="h-full transition-colors group-hover:border-primary/40">
                <CardHeader className="gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      {project.logoDataUrl ? (
                        <img
                          src={project.logoDataUrl}
                          alt=""
                          width={32}
                          height={32}
                          className="mt-0.5 size-8 shrink-0 rounded-[6px] border border-border object-cover"
                        />
                      ) : (
                        <span
                          className="mt-1 size-2.5 shrink-0 rounded-[2px]"
                          style={{ backgroundColor: project.accentColor }}
                          aria-hidden
                        />
                      )}
                      <div className="min-w-0">
                        <CardTitle className="line-clamp-2 group-hover:text-primary">{project.title}</CardTitle>
                        <p className="mt-1 line-clamp-2 text-[12px] text-muted-foreground">{project.description}</p>
                      </div>
                    </div>
                    <ProjectStatusBadge status={project.status} />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Progress value={progress} />
                  <div className="flex justify-between text-[11px] text-muted-foreground">
                    <span>{progress}% approved</span>
                    <span>
                      {approvedTasks}/{totalTasks} tasks
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 border-t border-border/70 pt-3 text-[11px]">
                    <div>
                      <p className="text-muted-foreground">Role</p>
                      <p className="font-medium capitalize">{role}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Dates</p>
                      <p className="font-medium">
                        {formatDate(project.startDate, "MMM d")} – {formatDate(project.endDate, "MMM d, yyyy")}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Members</p>
                      <p className="font-medium">{project.memberCount}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Overdue</p>
                      <p className={overdueTasks ? "font-medium text-red-600 dark:text-red-400" : "font-medium"}>
                        {overdueTasks}
                      </p>
                    </div>
                    {project.budgetCents != null && (
                      <div className="col-span-2">
                        <p className="text-muted-foreground">Budget</p>
                        <p className="font-medium">{formatMoney(project.budgetCents, project.currency)}</p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {filtered.some((s) => s.project.status === "draft") && (
        <p className="text-[11px] text-muted-foreground">
          {PROJECT_STATUS_META.draft.label} projects are only visible to their members. Activation is explicit and
          confirms the schedule.
        </p>
      )}
    </div>
  );
}

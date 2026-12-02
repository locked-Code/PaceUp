import Link from "next/link";
import { ArrowRight, CalendarClock, CheckCircle2, ClipboardCheck, FolderKanban, HardDrive, Inbox, ListTodo } from "lucide-react";
import { requireUser } from "@/lib/auth/session";import { getDashboardData } from "@/server/services/dashboard";
import { getPlatformSettings } from "@/server/services/admin";
import { getEntitlements } from "@/server/entitlements";
import { PageHeader, Stat, EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { UserAvatar } from "@/components/ui/avatar";
import { Alert } from "@/components/ui/alert";
import { DashboardTour } from "@/components/app/dashboard-tour";
import { SponsorCard } from "@/components/app/sponsor-card";
import { flagOverdueDeadlines } from "@/server/services/notifications";
import { TaskStatusBadge, ProjectStatusBadge } from "@/components/app/status-badges";
import { formatBytes, formatDate, isOverdue, relativeDayLabel, timeAgo } from "@/lib/utils";
import type { ProjectRole } from "@/lib/types";

const ROLE_RANK: Record<ProjectRole, number> = {
  owner: 6,
  manager: 5,
  lead: 4,
  reviewer: 3,
  contributor: 2,
  viewer: 1,
};

function greeting(timeZone: string): string {
  let hour = new Date().getHours();
  try {
    hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone }).format(new Date()));
  } catch {
    /* invalid timezone falls back to server time */
  }
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage() {
  const user = await requireUser();
  const [data, ctx, platform] = await Promise.all([getDashboardData(user), getEntitlements(user), getPlatformSettings()]);
  void flagOverdueDeadlines(user.id);
  const tourRole = data.summaries.reduce<ProjectRole | null>(
    (best, summary) => (best && ROLE_RANK[best] >= ROLE_RANK[summary.role] ? best : summary.role),
    null
  );

  const firstName = user.name.split(/\s+/)[0];
  const today = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: user.timezone || "UTC",
  }).format(new Date());

  const drafts = data.summaries.filter((s) => s.project.status === "draft" || s.project.status === "planned");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={today}
        title={`${greeting(user.timezone)} ${firstName}`}
        description={
          data.counts.activeProjects
            ? `You have ${data.counts.assignedOpen} open task${data.counts.assignedOpen === 1 ? "" : "s"} across ${data.counts.activeProjects} active project${data.counts.activeProjects === 1 ? "" : "s"}.`
            : "Create your first project to start planning work with your team."
        }
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/app/tasks">My tasks</Link>
            </Button>
            <Button asChild>
              <Link href="/app/projects/new">New project</Link>
            </Button>
          </>
        }
      />

      {platform.announcement && (
        <Alert variant="info">
          <span>
            <strong className="font-semibold">Platform notice:</strong> {platform.announcement}
          </span>
        </Alert>
      )}

      {!user.tutorialState?.dashboardTour && <DashboardTour role={tourRole} seen={false} />}

      {!user.emailVerified && (
        <Alert variant="warning">
          <span>
            Your email is not verified yet. Check your inbox for the verification link —{" "}
            <Link href="/verify-email" className="font-medium underline underline-offset-4">
              resend it here
            </Link>
            .
          </span>
        </Alert>
      )}

      {drafts.length > 0 && (
        <Alert variant="info">
          <span>
            {drafts.length} project{drafts.length === 1 ? " is" : "s are"} not active yet. Draft and planned projects stay
            hidden from work tracking until you activate them.{" "}
            <Link href="/app/projects?status=draft" className="font-medium underline underline-offset-4">
              Review projects
            </Link>
            .
          </span>
        </Alert>
      )}

      {data.pendingInvitations > 0 && (
        <Alert variant="default">
          <span>
            You have {data.pendingInvitations} pending invitation{data.pendingInvitations === 1 ? "" : "s"}.{" "}
            <Link href="/app/invitations" className="font-medium underline underline-offset-4">
              Review invitations
            </Link>
            .
          </span>
        </Alert>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Active projects"
          value={data.counts.activeProjects}
          icon={<FolderKanban className="size-4" />}
          hint={`${data.summaries.length} total workspace${data.summaries.length === 1 ? "" : "s"}`}
        />
        <Stat
          label="My open tasks"
          value={data.counts.assignedOpen}
          icon={<ListTodo className="size-4" />}
          hint={`${data.counts.dueSoon} due within 14 days`}
        />
        <Stat
          label="Awaiting my review"
          value={data.counts.reviewPending}
          icon={<ClipboardCheck className="size-4" />}
          hint="Submitted work you can review"
          tone={data.counts.reviewPending > 0 ? "warning" : "default"}
        />
        <Stat
          label="Storage used"
          value={`${data.storage.percent.toFixed(1)}%`}
          icon={<HardDrive className="size-4" />}
          hint={`${formatBytes(data.storage.usedBytes)} of ${formatBytes(data.storage.capacityBytes)}`}
          tone={data.storage.warning === "100" ? "danger" : data.storage.warning !== "ok" ? "warning" : "default"}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Assigned to you</CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/app/tasks">
                  View all <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {data.assigned.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="size-5" />}
                  title="Nothing assigned"
                  description="Tasks assigned to you across your active projects will appear here."
                />
              ) : (
                <ul className="divide-y divide-border/70">
                  {data.assigned.map((task) => (
                    <li key={task.id}>
                      <Link
                        href={`/app/projects/${task.projectId}?task=${task.id}`}
                        className="group flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0"
                      >
                        <TaskStatusBadge status={task.status} />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium group-hover:text-primary">
                          {task.title}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {task.projectTitle} · {task.phaseTitle}
                        </span>
                        <span
                          className={`text-[11px] font-medium ${isOverdue(task.dueDate, task.status) ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}
                        >
                          {relativeDayLabel(task.dueDate)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Waiting for your review</CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/app/tasks?filter=review">
                  Review queue <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {data.reviewQueue.length === 0 ? (
                <EmptyState
                  icon={<Inbox className="size-5" />}
                  title="No submissions waiting"
                  description="When teammates submit work for approval in projects you review, it shows up here."
                />
              ) : (
                <ul className="divide-y divide-border/70">
                  {data.reviewQueue.map((task) => (
                    <li key={task.id}>
                      <Link
                        href={`/app/projects/${task.projectId}?task=${task.id}`}
                        className="group flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0"
                      >
                        <span className="size-2 rounded-full bg-violet-500" />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium group-hover:text-primary">
                          {task.title}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          submitted by {task.submission?.submittedByName ?? "a teammate"} · {task.projectTitle}
                        </span>
                        <span className="text-[11px] text-muted-foreground">{timeAgo(task.submission?.submittedAt)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Projects</CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/app/projects">
                  All projects <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {data.summaries.length === 0 ? (
                <EmptyState
                  icon={<FolderKanban className="size-5" />}
                  title="No projects yet"
                  description="Create a project to define phases, batches and tasks. Nothing becomes visible to your team until you activate it."
                  action={
                    <Button asChild>
                      <Link href="/app/projects/new">Create your first project</Link>
                    </Button>
                  }
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.summaries.slice(0, 4).map(({ project, progress, totalTasks, overdueTasks, role }) => (
                    <Link
                      key={project.id}
                      href={`/app/projects/${project.id}`}
                      className="group rounded-lg border border-border bg-background p-3.5 transition-colors hover:border-primary/40"
                    >
                      <div className="flex items-start gap-2">
                        {project.logoDataUrl ? (
                          <img
                            src={project.logoDataUrl}
                            alt=""
                            width={28}
                            height={28}
                            className="mt-0.5 size-7 shrink-0 rounded-[5px] border border-border object-cover"
                          />
                        ) : (
                          <span
                            className="mt-0.5 size-2.5 shrink-0 rounded-[2px]"
                            style={{ backgroundColor: project.accentColor }}
                            aria-hidden
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-semibold group-hover:text-primary">{project.title}</p>
                          <p className="mt-0.5 text-[11px] capitalize text-muted-foreground">
                            {role} · {totalTasks} tasks
                            {overdueTasks > 0 ? ` · ${overdueTasks} overdue` : ""}
                          </p>
                        </div>
                        <ProjectStatusBadge status={project.status} />
                      </div>
                      <Progress className="mt-3" value={progress} aria-label={`${progress}% approved`} />
                      <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground">
                        <span>{progress}% approved</span>
                        <span>Due {formatDate(project.endDate)}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          {ctx.plan.slug === "free" && <SponsorCard settings={platform} />}
          <Card>
            <CardHeader>
              <CardTitle>Storage</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-end justify-between">
                <span className="text-2xl font-semibold tracking-tight">{data.storage.percent.toFixed(1)}%</span>
                <span className="text-[11px] text-muted-foreground">
                  {formatBytes(data.storage.usedBytes)} / {formatBytes(data.storage.capacityBytes)}
                </span>
              </div>
              <Progress
                value={data.storage.percent}
                indicatorClassName={
                  data.storage.warning === "100"
                    ? "bg-destructive"
                    : data.storage.warning !== "ok"
                      ? "bg-amber-500"
                      : undefined
                }
              />
              <p className="text-[11px] text-muted-foreground">
                {ctx.plan.name} plan{data.storage.packageName ? ` · ${data.storage.packageName} package` : ""} ·{" "}
                {data.storage.resourceCount} file{data.storage.resourceCount === 1 ? "" : "s"}
              </p>
              {data.storage.warning === "100" && (
                <p className="text-[11px] font-medium text-destructive">
                  Storage is full. Uploads are blocked until you free space or upgrade.
                </p>
              )}
              <Button variant="outline" size="sm" className="w-full" asChild>
                <Link href="/app/storage">Manage files & storage</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Upcoming deadlines</CardTitle>
            </CardHeader>
            <CardContent>
              {data.upcoming.length === 0 ? (
                <p className="py-2 text-[13px] text-muted-foreground">No tasks due in the next 14 days.</p>
              ) : (
                <ul className="space-y-2.5">
                  {data.upcoming.map((task) => (
                    <li key={task.id} className="flex items-start gap-2.5">
                      <CalendarClock className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/app/projects/${task.projectId}?task=${task.id}`}
                          className="block truncate text-[13px] font-medium hover:text-primary"
                        >
                          {task.title}
                        </Link>
                        <p className="text-[11px] text-muted-foreground">
                          {task.projectTitle} · {relativeDayLabel(task.dueDate)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
            </CardHeader>
            <CardContent>
              {data.activity.length === 0 ? (
                <p className="py-2 text-[13px] text-muted-foreground">Project activity will appear here.</p>
              ) : (
                <ul className="space-y-3">
                  {data.activity.map((event) => (
                    <li key={event.id} className="flex gap-2.5">
                      {event.actorName ? (
                        <UserAvatar name={event.actorName} size={22} className="mt-0.5" />
                      ) : (
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/60" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] leading-5 text-foreground/90">{event.summary}</p>
                        <p className="text-[10px] text-muted-foreground">{timeAgo(event.createdAt)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

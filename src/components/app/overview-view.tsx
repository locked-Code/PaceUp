import Link from "next/link";
import { AlertTriangle, CalendarRange, CircleDollarSign, Target, Users } from "lucide-react";
import type { ProjectBundle } from "@/server/services/projects";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/controls";
import { PriorityBadge, RoleBadge } from "@/components/app/status-badges";
import { PresenceAvatar } from "@/components/app/presence-avatar";
import { ProjectTimeline } from "@/components/app/countdown";
import { formatDate, formatMoney, isOverdue, relativeDayLabel } from "@/lib/utils";

function ListBlock({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div>
      <p className="label-caps">{title}</p>
      {items.length === 0 ? (
        <p className="mt-1 text-[12px] text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-1.5 space-y-1.5">
          {items.map((item, index) => (
            <li key={`${item}-${index}`} className="flex gap-2 text-[13px] leading-5">
              <span className="mt-2 size-1 shrink-0 rounded-full bg-primary/60" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function OverviewView({ bundle }: { bundle: ProjectBundle }) {
  const { project, phases, batches, tasks, members } = bundle;
  const activeTasks = tasks.filter((t) => t.status !== "cancelled");
  const approved = tasks.filter((t) => t.status === "approved").length;
  const overdue = tasks.filter((t) => t.status !== "approved" && t.status !== "cancelled" && isOverdue(t.dueDate, t.status));
  const progress = tasks.length ? Math.round((approved / tasks.length) * 100) : 0;
  const activeMembers = members.filter((m) => m.status === "active");
  const nextDue = [...activeTasks]
    .filter((t) => t.status !== "approved")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <ProjectTimeline
          startDate={project.startDate}
          endDate={project.endDate}
          nextDue={nextDue ? { title: nextDue.title, dueDate: nextDue.dueDate } : null}
        />
        <Card>
          <CardHeader>
            <CardTitle>About this project</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="whitespace-pre-line text-[14px] leading-6 text-foreground/90">{project.description}</p>
            {project.scope && (
              <div>
                <p className="label-caps">Scope</p>
                <p className="mt-1 whitespace-pre-line text-[13px] leading-6 text-muted-foreground">{project.scope}</p>
              </div>
            )}
            {project.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {project.tags.map((tag) => (
                  <span key={tag} className="rounded-[3px] border border-border bg-muted/50 px-1.5 py-0.5 text-[11px]">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Objectives & outcomes</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <ListBlock title="Objectives" items={project.objectives} empty="No objectives recorded yet." />
            <ListBlock title="Deliverables" items={project.deliverables} empty="No deliverables recorded yet." />
            <ListBlock title="Success criteria" items={project.successCriteria} empty="No success criteria yet." />
            <div>
              <p className="label-caps">Risks</p>
              {project.risks.length === 0 ? (
                <p className="mt-1 text-[12px] text-muted-foreground">No risks recorded yet.</p>
              ) : (
                <ul className="mt-1.5 space-y-1.5">
                  {project.risks.map((risk, index) => (
                    <li key={`${risk}-${index}`} className="flex gap-2 text-[13px] leading-5">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
                      <span>{risk}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <ListBlock title="Stakeholders" items={project.stakeholders} empty="No stakeholders recorded." />
            <div>
              <p className="label-caps">Structure</p>
              <p className="mt-1 text-[13px]">
                {project.hierarchyLabels.level1} → {project.hierarchyLabels.level2} → Task
              </p>
              <p className="text-[11px] text-muted-foreground">
                {phases.length} {project.hierarchyLabels.level1.toLowerCase()}
                {phases.length === 1 ? "" : "s"} · {batches.length} {project.hierarchyLabels.level2.toLowerCase()}
                {batches.length === 1 ? "" : "es"} · {tasks.length} task{tasks.length === 1 ? "" : "s"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Delivery snapshot</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex items-end justify-between">
                <span className="text-2xl font-semibold tracking-tight">{progress}%</span>
                <span className="text-[11px] text-muted-foreground">
                  {approved}/{tasks.length} approved
                </span>
              </div>
              <Progress className="mt-2" value={progress} />
            </div>
            <dl className="grid grid-cols-2 gap-3 text-[12px]">
              <div>
                <dt className="text-muted-foreground">Start</dt>
                <dd className="font-medium">{formatDate(project.startDate)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">End</dt>
                <dd className="font-medium">{formatDate(project.endDate)}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-muted-foreground">
                  <CalendarRange className="size-3" /> Next deadline
                </dt>
                <dd className="font-medium">{nextDue ? `${relativeDayLabel(nextDue.dueDate)}` : "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Overdue</dt>
                <dd className={overdue.length ? "font-medium text-red-600 dark:text-red-400" : "font-medium"}>
                  {overdue.length}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-muted-foreground">
                  <CircleDollarSign className="size-3" /> Budget
                </dt>
                <dd className="font-medium">
                  {project.budgetCents != null ? formatMoney(project.budgetCents, project.currency) : "Not set"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Priority</dt>
                <dd>
                  <PriorityBadge priority={project.priority} />
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Team</CardTitle>
            <Link href={`/app/projects/${project.id}?tab=members`} className="text-[11px] font-medium text-primary hover:underline">
              Manage
            </Link>
          </CardHeader>
          <CardContent>
            {activeMembers.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">No active members.</p>
            ) : (
              <ul className="space-y-2">
                {activeMembers.slice(0, 6).map((member) => (
                  <li key={member.id} className="flex items-center gap-2.5">
                    <PresenceAvatar userId={member.userId} name={member.user?.name ?? "Member"} src={member.user?.avatarUrl} size={26} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-medium">{member.user?.name ?? "Member"}</p>
                      <p className="truncate text-[10px] text-muted-foreground">{member.user?.email}</p>
                    </div>
                    <RoleBadge role={member.role} />
                  </li>
                ))}
              </ul>
            )}
            {activeMembers.length > 6 && (
              <p className="mt-2 text-[11px] text-muted-foreground">+{activeMembers.length - 6} more members</p>
            )}
            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Users className="size-3.5" /> {activeMembers.length} active · {bundle.invitations.filter((i) => i.status === "pending").length} invited
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent>
            {bundle.activity.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">No activity yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {bundle.activity.slice(0, 6).map((event) => (
                  <li key={event.id} className="text-[12px] leading-5">
                    <p className="text-foreground/90">{event.summary}</p>
                    <p className="text-[10px] text-muted-foreground">{formatDate(event.createdAt, "MMM d, HH:mm")}</p>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href={`/app/projects/${project.id}?tab=activity`}
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              <Target className="size-3" /> Full activity log
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

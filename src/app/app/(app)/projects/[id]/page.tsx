import type { Metadata } from "next";
import Link from "next/link";
import { WalletCards } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getProjectBundle } from "@/server/services/projects";
import { getEntitlements } from "@/server/entitlements";
import { getCalendarData, buildGanttRows } from "@/server/services/calendar";
import { getProjectUnreadCount } from "@/server/services/messaging";
import { listProjectResources } from "@/server/services/storage";
import { listPolls } from "@/server/services/polls";
import { listDiscussions } from "@/server/services/discussions";
import { listTeams } from "@/server/services/teams";
import { getProjectAnalytics } from "@/server/services/analytics";
import { getCanvas } from "@/server/services/canvas";
import { AppError } from "@/lib/errors";
import { OverviewView } from "@/components/app/overview-view";
import { ProjectHeader } from "@/components/app/project-header";
import { PlanView } from "@/components/app/plan-view";
import { TasksView } from "@/components/app/tasks-view";
import { CalendarView } from "@/components/app/calendar-view";
import { DiscussionView } from "@/components/app/discussion-view";
import { TeamsView } from "@/components/app/teams-view";
import { AnalyticsView } from "@/components/app/analytics-view";
import { CanvasView } from "@/components/app/canvas-view";
import { NotebookView } from "@/components/app/notebook-view";
import { ProposalView } from "@/components/app/proposal-view";
import { BudgetView } from "@/components/app/budget-view";
import { getProjectBudget } from "@/server/services/ledger";
import { listNotebooks } from "@/server/services/notebooks";
import { MessageDock } from "@/components/app/message-dock";
import { MembersView } from "@/components/app/members-view";
import { ResourcesView } from "@/components/app/resources-view";
import { PollsView } from "@/components/app/polls-view";
import { ActivityView } from "@/components/app/activity-view";
import { ProjectSettingsView } from "@/components/app/project-settings-view";
import { ProjectLockScreen } from "@/components/app/project-lock-screen";
import { AppealForm } from "@/components/app/appeal-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ProjectAccent } from "@/components/theme/theme-provider";

export const metadata: Metadata = { title: "Project" };

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "plan", label: "Plan" },
  { key: "tasks", label: "Tasks" },
  { key: "calendar", label: "Calendar & Gantt" },
  { key: "chat", label: "Chat" },
  { key: "discussion", label: "Discussion" },
  { key: "teams", label: "Teams" },
  { key: "insights", label: "Insights" },
  { key: "canvas", label: "Canvas" },
  { key: "notebook", label: "Notebook" },
  { key: "proposal", label: "AI proposals" },
  { key: "budget", label: "Budget & rating" },
  { key: "members", label: "Members" },
  { key: "resources", label: "Files" },
  { key: "polls", label: "Polls" },
  { key: "activity", label: "Activity" },
  { key: "settings", label: "Settings" },
];

export default async function ProjectWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; task?: string; phase?: string; batch?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser();

  let bundle: Awaited<ReturnType<typeof getProjectBundle>>;
  try {
    bundle = await getProjectBundle(id, user);
  } catch (error) {
    if (error instanceof AppError && error.code === "project_locked") {
      return <ProjectLockScreen projectId={id} />;
    }
    if (error instanceof AppError && error.code === "membership_suspended") {
      return (
        <div className="mx-auto max-w-xl space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Your membership is suspended</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-[13px] text-muted-foreground">
                A project manager suspended your access to this project. If you believe this is a mistake, you can
                appeal. Suspensions are decided by people, never by AI. You will be notified when your appeal is
                reviewed.
              </p>
              <AppealForm projectId={id} />
              <Button variant="outline" asChild>
                <Link href="/app">Back to console</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }
    if (error instanceof AppError && error.code !== "project_not_found") {
      return (
        <Card>
          <CardHeader>
            <CardTitle>You can’t open this project</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-[13px] text-muted-foreground">{error.message}</p>
            <Button variant="outline" asChild>
              <Link href="/app/projects">Back to projects</Link>
            </Button>
          </CardContent>
        </Card>
      );
    }
    notFound();
  }

  const { project } = bundle;
  const ctx = await getEntitlements(user);
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : "overview";
  if (tab === "chat") redirect(`/app/projects/${project.id}/chat`);
  const role = bundle.membership.role;

  const isOwner = project.ownerId === user.id;
  const canEditSettings = isOwner;
  const canManageProject = bundle.capabilities.includes("project.edit");
  const canActivate = bundle.capabilities.includes("project.activate");
  const canDelete = bundle.capabilities.includes("project.delete");
  const canStatus = bundle.capabilities.includes("project.edit");
  const chatUnread = await getProjectUnreadCount(project.id, user, bundle.membership);

  let body: React.ReactNode;
  if (tab === "plan") {
    body = <PlanView bundle={bundle} canManage={bundle.capabilities.includes("structure.manage")} />;
  } else if (tab === "tasks") {
    body = (
      <TasksView
        bundle={bundle}
        currentUserId={user.id}
        initialTaskId={sp.task}
        initialPhaseId={sp.phase}
        initialBatchId={sp.batch}
      />
    );
  } else if (tab === "calendar") {
    const calendar = await getCalendarData(project.id, user);
    body = (
      <CalendarView
        data={calendar}
        ganttRows={buildGanttRows(calendar.phases, calendar.batches, calendar.tasks)}
        ganttAllowed={ctx.plan.entitlements.gantt}
        planName={ctx.plan.name}
      />
    );
  } else if (tab === "chat") {
    // Handled by the full-screen chat route above.
    body = null;
  } else if (tab === "discussion") {
    const discussions = await listDiscussions(project.id, user);
    body = (
      <DiscussionView
        projectId={project.id}
        posts={discussions}
        currentUserId={user.id}
        canPost={bundle.capabilities.includes("chat.post")}
        leadership={["owner", "manager", "lead"].includes(role)}
      />
    );
  } else if (tab === "teams") {
    const teams = await listTeams(project.id, user);
    body = (
      <TeamsView
        projectId={project.id}
        bundle={bundle}
        teams={teams}
        canManage={canManageProject}
        canDelegate={bundle.capabilities.includes("members.manage")}
        subteamsAllowed={ctx.plan.entitlements.subteams}
        assistantsAllowed={ctx.plan.entitlements.assistants}
        teamsLimit={ctx.plan.limits.teamsPerProject}
        planName={ctx.plan.name}
      />
    );
  } else if (tab === "canvas") {
    if (!ctx.plan.entitlements.canvas) {
      body = (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <WalletCards className="size-4" /> Canvas is a paid feature
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-[13px] text-muted-foreground">
              Planning diagrams, AI-assisted generation, PNG/PDF export and version history are included in plans with
              Canvas. Upgrade to draw, generate and share diagrams for this project.
            </p>
            <Button asChild>
              <Link href="/app/billing">See plans</Link>
            </Button>
          </CardContent>
        </Card>
      );
    } else {
      const canvas = await getCanvas(project.id, user);
      body = <CanvasView projectId={project.id} initial={canvas} />;
    }
  } else if (tab === "notebook") {
    const notes = await listNotebooks(project.id, user);
    body = (
      <NotebookView
        projectId={project.id}
        projectTitle={project.title}
        notebooks={notes}
        phases={bundle.phases.map((phase) => ({ id: phase.id, title: phase.title }))}
        batches={bundle.batches.map((batch) => ({ id: batch.id, title: batch.title }))}
        tasks={bundle.tasks.map((task) => ({ id: task.id, title: task.title }))}
        canEdit={bundle.capabilities.includes("notebook.edit") && ctx.plan.entitlements.notebook}
        locked={!ctx.plan.entitlements.notebook && bundle.capabilities.includes("notebook.edit")}
      />
    );
  } else if (tab === "proposal") {
    body = (
      <ProposalView
        projectId={project.id}
        phases={bundle.phases.map((phase) => ({ id: phase.id, title: phase.title }))}
        batches={bundle.batches.map((batch) => ({ id: batch.id, title: batch.title, phaseId: batch.phaseId }))}
        canApply={bundle.capabilities.includes("task.create")}
      />
    );
  } else if (tab === "insights") {
    const analytics = await getProjectAnalytics(project.id, user);
    body = (
      <AnalyticsView
        data={analytics}
        allowed={ctx.plan.entitlements.advancedAnalytics}
        planName={ctx.plan.name}
      />
    );
  } else if (tab === "members") {
    body = <MembersView bundle={bundle} currentUserId={user.id} />;
  } else if (tab === "resources") {
    const resources = await listProjectResources(project.id);
    body = (
      <ResourcesView
        project={project}
        resources={resources}
        canUpload={bundle.capabilities.includes("resource.upload")}
        phases={bundle.phases.map((phase) => ({ id: phase.id, title: phase.title }))}
        batches={bundle.batches.map((batch) => ({ id: batch.id, title: batch.title, phaseId: batch.phaseId }))}
      />
    );
  } else if (tab === "polls") {
    const polls = await listPolls(project.id, user);
    body = (
      <PollsView
        projectId={project.id}
        polls={polls}
        canManage={bundle.capabilities.includes("poll.manage")}
        pollsAllowed={ctx.plan.entitlements.polls}
        planName={ctx.plan.name}
      />
    );
  } else if (tab === "activity") {
    body = <ActivityView events={bundle.activity} projectId={project.id} />;
  } else if (tab === "budget") {
    const budget = await getProjectBudget(user, project.id);
    body = <BudgetView projectId={project.id} budget={budget} />;
  } else if (tab === "settings") {
    body = <ProjectSettingsView bundle={bundle} canEdit={canEditSettings} />;
  } else {
    body = <OverviewView bundle={bundle} />;
  }

  return (
    <ProjectAccent color={project.accentColor}>
    <div className="space-y-5">
      <ProjectHeader
        project={project}
        role={role}
        canEdit={canManageProject}
        canActivate={canActivate}
        canDelete={canDelete}
        canStatus={canStatus}
        canEditSettings={canEditSettings}
      />

      <nav className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto border-b border-border px-1" aria-label="Project sections">
        {TABS.map((item) => (
          <Link
            key={item.key}
            href={item.key === "chat" ? `/app/projects/${project.id}/chat` : `/app/projects/${project.id}?tab=${item.key}`}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 py-2 text-[12.5px] font-medium transition-colors",
              tab === item.key
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
            aria-current={tab === item.key ? "page" : undefined}
          >
            {item.label}
            {item.key === "tasks" && <span className="ml-1 text-[10px] text-muted-foreground">{bundle.tasks.length}</span>}
            {item.key === "chat" && chatUnread > 0 && (
              <span className="ml-1.5 rounded-full bg-primary px-1.5 text-[10px] font-semibold leading-4 text-primary-foreground">
                {chatUnread > 99 ? "99+" : chatUnread}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {body}
      <MessageDock projectId={project.id} currentUserId={user.id} canPost={bundle.capabilities.includes("chat.post")} />
    </div>
    </ProjectAccent>
  );
}

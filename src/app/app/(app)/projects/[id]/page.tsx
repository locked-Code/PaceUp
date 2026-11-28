import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getProjectBundle } from "@/server/services/projects";
import { getEntitlements } from "@/server/entitlements";
import { getCalendarData, buildGanttRows } from "@/server/services/calendar";
import { listMessages } from "@/server/services/messaging";
import { listProjectResources } from "@/server/services/storage";
import { listPolls } from "@/server/services/polls";
import { AppError } from "@/lib/errors";
import { OverviewView } from "@/components/app/overview-view";
import { ProjectHeader } from "@/components/app/project-header";
import { PlanView } from "@/components/app/plan-view";
import { TasksView } from "@/components/app/tasks-view";
import { CalendarView } from "@/components/app/calendar-view";
import { ChatView } from "@/components/app/chat-view";
import { MembersView } from "@/components/app/members-view";
import { ResourcesView } from "@/components/app/resources-view";
import { PollsView } from "@/components/app/polls-view";
import { ActivityView } from "@/components/app/activity-view";
import { ProjectSettingsView } from "@/components/app/project-settings-view";
import { AppealForm } from "@/components/app/appeal-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Project" };

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "plan", label: "Plan" },
  { key: "tasks", label: "Tasks" },
  { key: "calendar", label: "Calendar & Gantt" },
  { key: "chat", label: "Chat" },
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
                <Link href="/app">Back to dashboard</Link>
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
  const role = bundle.membership.role;

  const canEditSettings = bundle.capabilities.includes("project.edit");
  const canActivate = bundle.capabilities.includes("project.activate");
  const canDelete = bundle.capabilities.includes("project.delete");
  const canStatus = bundle.capabilities.includes("project.edit");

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
    const messages = await listMessages(project.id, user);
    body = <ChatView projectId={project.id} messages={messages} currentUserId={user.id} canPost={bundle.capabilities.includes("chat.post")} />;
  } else if (tab === "members") {
    body = <MembersView bundle={bundle} currentUserId={user.id} />;
  } else if (tab === "resources") {
    const resources = await listProjectResources(project.id);
    body = <ResourcesView project={project} resources={resources} canUpload={bundle.capabilities.includes("resource.upload")} />;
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
  } else if (tab === "settings") {
    body = <ProjectSettingsView bundle={bundle} canEdit={canEditSettings} />;
  } else {
    body = <OverviewView bundle={bundle} />;
  }

  return (
    <div className="space-y-5">
      <ProjectHeader
        project={project}
        role={role}
        canEdit={canEditSettings}
        canActivate={canActivate}
        canDelete={canDelete}
        canStatus={canStatus}
        canEditSettings={canEditSettings}
      />

      <nav className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto border-b border-border px-1" aria-label="Project sections">
        {TABS.map((item) => (
          <Link
            key={item.key}
            href={`/app/projects/${project.id}?tab=${item.key}`}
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
          </Link>
        ))}
      </nav>

      {body}
    </div>
  );
}

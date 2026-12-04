"use server";

import { ok, type ActionResult, AppError } from "@/lib/errors";
import { requireAdmin, requireUser } from "@/lib/auth/session";
import { runAction } from "@/server/action-utils";
import { runAiAssist, type AiResult } from "@/server/services/ai";
import { getOrganizationDashboard } from "@/server/services/organizations";
import { getAdminOverview } from "@/server/services/admin";
import { getInstitutionDashboard } from "@/server/services/institutions";
import { getSupervisionWorkspace } from "@/server/services/supervision";

function metricsPrompt(scope: string, data: unknown): string {
  return [
    `Scope: ${scope}. These metrics were computed by the server; use only them.`,
    JSON.stringify(data, null, 2).slice(0, 6000),
  ].join("\n\n");
}

export async function generateOrganizationInsightsAction(): Promise<ActionResult<AiResult>> {
  return runAction(async () => {
    const user = await requireUser();
    const dashboard = await getOrganizationDashboard(user);
    if (!dashboard || !dashboard.isManager) {
      throw new AppError("Only organization owners and admins can generate insights.", { status: 403 });
    }
    const { org, members, seatsUsed, aiUsage, subscription } = dashboard;
    const prompt = metricsPrompt("organization", {
      name: org.name,
      status: org.status,
      seatsUsed,
      seatLimit: org.seatLimit,
      memberCount: members.length,
      memberRoles: members.reduce<Record<string, number>>((acc, member) => {
        acc[member.role] = (acc[member.role] ?? 0) + 1;
        return acc;
      }, {}),
      projectsIncluded: org.projectsIncluded,
      storageMb: org.storageMb,
      aiPerMonth: org.aiPerMonth,
      aiUsed: aiUsage,
      subscriptionStatus: subscription?.status ?? null,
      subscriptionInterval: subscription?.interval ?? null,
    });
    const result = await runAiAssist(user, "org_insights", { prompt });
    return ok(result, "Advisory insights generated. Review before acting.");
  });
}

export async function generateInstitutionInsightsAction(): Promise<ActionResult<AiResult>> {
  return runAction(async () => {
    const user = await requireUser();
    const dashboard = await getInstitutionDashboard(user);
    if (!dashboard || (!dashboard.isManager && !dashboard.isLecturer)) {
      throw new AppError("Only institution managers and lecturers can generate insights.", { status: 403 });
    }
    const prompt = metricsPrompt("institution", {
      name: dashboard.org.name,
      students: dashboard.students,
      lecturers: dashboard.lecturers,
      studentLimit: dashboard.studentLimit,
      lecturerLimit: dashboard.lecturerLimit,
      pendingApprovals: dashboard.pendingCount,
      cohorts: dashboard.cohorts.length,
      groups: dashboard.groups.length,
      projects: dashboard.projects.length,
      invitesPending: dashboard.invites.filter((invite) => invite.status === "pending").length,
    });
    const result = await runAiAssist(user, "institution_insights", { prompt });
    return ok(result, "Advisory insights generated. Review before acting.");
  });
}

export async function generateSupervisionInsightsAction(): Promise<ActionResult<AiResult>> {
  return runAction(async () => {
    const user = await requireUser();
    const workspace = await getSupervisionWorkspace(user);
    if (!workspace.isSupervisor) {
      throw new AppError("Only supervisors can generate supervision insights.", { status: 403 });
    }
    const completed = workspace.sessions.filter((session) => session.status === "completed").length;
    const upcoming = workspace.sessions.filter((session) => session.status === "scheduled").length;
    const prompt = metricsPrompt("supervision", {
      supervisees: workspace.supervisees.length,
      limit: workspace.limit,
      projects: workspace.projects.length,
      sessionsCompleted: completed,
      sessionsScheduled: upcoming,
      totalSessions: workspace.sessions.length,
    });
    const result = await runAiAssist(user, "supervision_insights", { prompt });
    return ok(result, "Advisory insights generated. Review before acting.");
  });
}

export async function generateAdminBriefingAction(): Promise<ActionResult<AiResult>> {
  return runAction(async () => {
    const admin = await requireAdmin();
    const data = await getAdminOverview();
    const prompt = metricsPrompt("platform", {
      users: data.counts.users,
      activeUsers: data.counts.activeUsers,
      suspendedUsers: data.counts.suspendedUsers,
      projects: data.counts.projects,
      activeProjects: data.counts.activeProjects,
      activeSubscriptions: data.counts.activeSubscriptions,
      mrrCents: data.revenue.mrrCents,
      lifetimePaidCents: data.revenue.paidInvoicesCents,
      aiRequestsThisMonth: data.ai.requestsThisMonth,
      aiCostCentsThisMonth: data.ai.costCentsThisMonth,
      storageBytes: data.storage.totalBytes,
      continents: data.continents,
    });
    const result = await runAiAssist(admin, "admin_briefing", { prompt });
    return ok(result, "Advisory briefing generated. Review before acting.");
  });
}

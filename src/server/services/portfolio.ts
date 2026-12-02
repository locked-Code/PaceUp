import { createHash, randomBytes } from "node:crypto";
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { notify } from "@/lib/notify";
import { logAudit } from "@/server/access";
import type {
  MembershipEvent,
  Organization,
  OrganizationMember,
  PortfolioAccessRequest,
  PortfolioScope,
  PortfolioShare,
  Project,
  ProjectMember,
  Recommendation,
  Team,
  TeamMember,
  User,
} from "@/lib/types";
import { getEntitlements, requireFeature } from "@/server/entitlements";
import { privacyDeparturesFor } from "./membership-events";

export interface PortfolioProjectView {
  id: string;
  title: string;
  description: string;
  tags: string[];
  status: Project["status"];
  startDate: string;
  endDate: string;
  accentColor: string;
  role: ProjectMember["role"];
}

export interface PortfolioShareSummary {
  id: string;
  label: string;
  scope: PortfolioScope;
  scopeLabel: string;
  tokenPreview: string;
  requiresAuth: boolean;
  includeContact: boolean;
  includeDepartures: boolean;
  expiresAt: string | null;
  revokedAt: string | null;
  views: number;
  hiddenCount: number;
  createdAt: string;
}

export interface PortfolioScopeOption {
  scope: PortfolioScope;
  scopeId: string | null;
  label: string;
  hint: string;
  locked?: boolean;
}

export interface PortfolioTeamView {
  id: string;
  name: string;
  projectTitle: string;
  role: string;
  memberCount: number;
}

export interface PortfolioRecommendationView extends Recommendation {
  fromName: string;
}

export interface PortfolioData {
  projects: PortfolioProjectView[];
  shares: PortfolioShareSummary[];
  recommendations: PortfolioRecommendationView[];
  requests: (PortfolioAccessRequest & { shareLabel: string })[];
  departures: MembershipEvent[];
  teams: PortfolioTeamView[];
  scopeOptions: PortfolioScopeOption[];
  orgName: string | null;
}

async function portfolioProjectsFor(userId: string): Promise<PortfolioProjectView[]> {
  const db = getStore();
  const memberships = await db
    .collection<ProjectMember>("project_members")
    .find({ where: { userId, status: "active" } });
  const projects = await db.collection<Project>("projects").find();
  const byId = new Map(projects.map((p) => [p.id, p]));
  const views: (PortfolioProjectView | null)[] = memberships.map((membership): PortfolioProjectView | null => {
    const project = byId.get(membership.projectId);
    if (!project || project.status === "draft" || project.status === "archived") return null;
    return {
      id: project.id,
      title: project.title,
      description: project.description,
      tags: project.tags,
      status: project.status,
      startDate: project.startDate,
      endDate: project.endDate,
      accentColor: project.accentColor,
      role: membership.role,
    };
  });
  return views
    .filter((entry): entry is PortfolioProjectView => Boolean(entry))
    .sort((a, b) => b.endDate.localeCompare(a.endDate));
}

export async function getPortfolioData(user: User): Promise<PortfolioData> {
  const db = getStore();
  const [projects, shares, recommendations, requests, users, departures, links, teams, org] = await Promise.all([
    portfolioProjectsFor(user.id),
    db.collection<PortfolioShare>("portfolio_shares").find({
      where: { userId: user.id },
      orderBy: { field: "createdAt", direction: "desc" },
    }),
    db.collection<Recommendation>("recommendations").find({ where: { toUserId: user.id }, limit: 20 }),
    db.collection<PortfolioAccessRequest>("portfolio_requests").find({
      where: { ownerId: user.id },
      orderBy: { field: "createdAt", direction: "desc" },
      limit: 20,
    }),
    db.collection<User>("users").find(),
    privacyDeparturesFor(user.id),
    db.collection<TeamMember>("team_members").find(),
    db.collection<Team>("teams").find(),
    user.orgId ? db.collection<Organization>("organizations").get(user.orgId) : Promise.resolve(null),
  ]);
  const userById = new Map(users.map((u) => [u.id, u]));
  const shareById = new Map(shares.map((s) => [s.id, s]));
  const allProjects = await db.collection<Project>("projects").find();
  const projectById = new Map(allProjects.map((p) => [p.id, p]));

  const teamViews: PortfolioTeamView[] = links
    .filter((link) => link.userId === user.id)
    .map((link) => {
      const team = teams.find((t) => t.id === link.teamId);
      const project = team ? projectById.get(team.projectId) : null;
      if (!team || !project || project.status === "archived") return null;
      return {
        id: team.id,
        name: team.name,
        projectTitle: project.title,
        role: link.isLead ? "Team lead" : "Member",
        memberCount: links.filter((other) => other.teamId === link.teamId).length,
      };
    })
    .filter((team): team is PortfolioTeamView => Boolean(team));

  const ctx = await getEntitlements(user);
  const scopeOptions: PortfolioScopeOption[] = [
    { scope: "user", scopeId: null, label: "Personal portfolio", hint: "Your projects, recommendations and work history." },
  ];
  for (const team of teamViews) {
    scopeOptions.push({
      scope: "team",
      scopeId: team.id,
      label: `Team · ${team.name}`,
      hint: `${team.projectTitle} — team page with members and shared work.`,
      locked: !ctx.plan.entitlements.teamPortfolio,
    });
  }
  if (org && org.status === "active" && (org.ownerId === user.id || user.orgRole === "admin")) {
    scopeOptions.push({
      scope: "organization",
      scopeId: org.id,
      label: `Organization · ${org.name}`,
      hint: "Organization page with members and active projects.",
    });
  }

  return {
    projects,
    shares: shares.map((share) => ({
      id: share.id,
      label: share.label,
      scope: share.scope ?? "user",
      scopeLabel:
        share.scope === "team"
          ? `Team · ${teams.find((t) => t.id === share.scopeId)?.name ?? "team"}`
          : share.scope === "organization"
            ? `Organization · ${org?.name ?? "organization"}`
            : "Personal",
      tokenPreview: share.tokenPreview,
      requiresAuth: share.requiresAuth,
      includeContact: share.includeContact,
      includeDepartures: share.includeDepartures ?? false,
      expiresAt: share.expiresAt ?? null,
      revokedAt: share.revokedAt ?? null,
      views: share.views,
      hiddenCount: share.hiddenProjectIds.length,
      createdAt: share.createdAt,
    })),
    recommendations: recommendations.map((rec) => ({
      ...rec,
      fromName: userById.get(rec.fromUserId)?.name ?? "Teammate",
    })),
    requests: requests.map((request) => ({
      ...request,
      shareLabel: shareById.get(request.shareId)?.label ?? "Share link",
    })),
    departures,
    teams: teamViews,
    scopeOptions,
    orgName: org?.name ?? null,
  };
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface CreatedShare {
  share: PortfolioShareSummary;
  token: string;
}

export async function createPortfolioShare(
  user: User,
  input: {
    label: string;
    scope: PortfolioScope;
    scopeId: string | null;
    requiresAuth: boolean;
    includeContact: boolean;
    includeDepartures: boolean;
    expiresInDays?: number | null;
    hiddenProjectIds: string[];
  }
): Promise<CreatedShare> {
  if (!checkRateLimit(`portfolio-share:${user.id}`, 10, 60 * 60_000).ok) {
    throw new AppError("Too many share links created recently. Try again later.", { status: 429 });
  }
  const db = getStore();
  if (input.scope === "team") {
    const ctx = await getEntitlements(user);
    requireFeature(ctx, "teamPortfolio");
    const link = input.scopeId
      ? (
          await db
            .collection<TeamMember>("team_members")
            .find({ where: { teamId: input.scopeId, userId: user.id }, limit: 1 })
        )[0]
      : null;
    if (!link) throw new AppError("You can only publish a portfolio for a team you belong to.", { status: 403 });
  }
  if (input.scope === "organization") {
    const org = input.scopeId ? await db.collection<Organization>("organizations").get(input.scopeId) : null;
    if (!org || org.status !== "active") throw new AppError("Organization not found or not active.", { status: 404 });
    if (org.ownerId !== user.id && user.orgRole !== "admin") {
      throw new AppError("Only the organization owner or an admin can publish its portfolio.", { status: 403 });
    }
  }
  const allowed = new Set((await portfolioProjectsFor(user.id)).map((p) => p.id));
  const hidden = input.scope === "user" ? input.hiddenProjectIds.filter((id) => allowed.has(id)) : [];
  const label = input.label.trim().slice(0, 80) || "Portfolio link";
  const token = randomBytes(24).toString("base64url");
  const now = nowIso();
  const expiresAt =
    input.expiresInDays && input.expiresInDays > 0
      ? new Date(Date.now() + Math.min(365, input.expiresInDays) * 86_400_000).toISOString()
      : null;

  const share: PortfolioShare = {
    id: crypto.randomUUID(),
    userId: user.id,
    scope: input.scope,
    scopeId: input.scopeId,
    tokenHash: hashToken(token),
    tokenPreview: token.slice(-6),
    label,
    requiresAuth: input.requiresAuth,
    passcodeHash: null,
    expiresAt,
    revokedAt: null,
    views: 0,
    includeContact: input.includeContact,
    includeDepartures: input.includeDepartures,
    hiddenProjectIds: hidden,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<PortfolioShare>("portfolio_shares").insert(share);
  await logAudit({
    actor: user,
    action: "portfolio.share.created",
    targetType: "portfolio_share",
    targetId: share.id,
    meta: { scope: share.scope, scopeId: share.scopeId, requiresAuth: share.requiresAuth, expiresAt },
  });
  return {
    token,
    share: {
      id: share.id,
      label,
      scope: input.scope,
      scopeLabel: input.scope === "user" ? "Personal" : input.scope === "team" ? "Team" : "Organization",
      tokenPreview: share.tokenPreview,
      requiresAuth: share.requiresAuth,
      includeContact: share.includeContact,
      includeDepartures: share.includeDepartures ?? false,
      expiresAt,
      revokedAt: null,
      views: 0,
      hiddenCount: hidden.length,
      createdAt: now,
    },
  };
}

export async function revokePortfolioShare(user: User, shareId: string): Promise<void> {
  const db = getStore();
  const share = await db.collection<PortfolioShare>("portfolio_shares").get(shareId);
  if (!share || share.userId !== user.id) throw new AppError("Share link not found.", { status: 404 });
  if (share.revokedAt) return;
  await db.collection<PortfolioShare>("portfolio_shares").update(shareId, { revokedAt: nowIso(), updatedAt: nowIso() });
  await logAudit({ actor: user, action: "portfolio.share.revoked", targetType: "portfolio_share", targetId: shareId });
}

export interface PublicPortfolio {
  status: "ok" | "auth_required" | "expired" | "not_found";
  scope?: PortfolioScope;
  ownerName?: string;
  owner?: Pick<User, "id" | "name" | "avatarUrl" | "profession" | "bio" | "skills" | "website" | "country">;
  team?: {
    name: string;
    description: string;
    projectTitle: string;
    leadName: string;
    members: { name: string; role: string }[];
  };
  organization?: {
    name: string;
    memberCount: number;
    members: { name: string; role: string }[];
  };
  projects?: PortfolioProjectView[];
  recommendations?: { fromName: string; message: string; tags: string[] }[];
  departures?: {
    scope: string;
    action: "suspend" | "remove";
    scopeName: string;
    reasons: string[];
    note: string;
    createdAt: string;
  }[];
  includeContact?: boolean;
  contact?: { email: string; website?: string | null };
  shareLabel?: string;
}

export async function getPublicPortfolio(token: string, viewer: User | null): Promise<PublicPortfolio> {
  const db = getStore();
  const share = (
    await db.collection<PortfolioShare>("portfolio_shares").find({ where: { tokenHash: hashToken(token) }, limit: 1 })
  )[0];
  if (!share || share.revokedAt) return { status: "not_found" };
  const scope: PortfolioScope = share.scope ?? "user";
  const owner = await db.collection<User>("users").get(share.userId);
  if (!owner || owner.status === "deleted") return { status: "not_found" };
  const team = scope === "team" && share.scopeId ? await db.collection<Team>("teams").get(share.scopeId) : null;
  const org =
    scope === "organization" && share.scopeId
      ? await db.collection<Organization>("organizations").get(share.scopeId)
      : null;
  const subjectName = scope === "team" ? team?.name : scope === "organization" ? org?.name : owner.name;
  if (scope === "team" && !team) return { status: "not_found" };
  if (scope === "organization" && (!org || org.status !== "active")) return { status: "not_found" };
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
    return { status: "expired", ownerName: subjectName };
  }
  if (share.requiresAuth && !viewer) {
    return { status: "auth_required", ownerName: subjectName, shareLabel: share.label };
  }

  await db.collection<PortfolioShare>("portfolio_shares").update(share.id, {
    views: (share.views ?? 0) + 1,
    updatedAt: nowIso(),
  });

  if (scope === "team" && team) {
    const [links, project, recs, users] = await Promise.all([
      db.collection<TeamMember>("team_members").find({ where: { teamId: team.id } }),
      db.collection<Project>("projects").get(team.projectId),
      db.collection<Recommendation>("recommendations").find({ where: { teamId: team.id }, limit: 6 }),
      db.collection<User>("users").find(),
    ]);
    const userById = new Map(users.map((u) => [u.id, u]));
    return {
      status: "ok",
      scope,
      ownerName: team.name,
      team: {
        name: team.name,
        description: team.description ?? "",
        projectTitle: project?.title ?? "Project",
        leadName: team.leadId ? userById.get(team.leadId)?.name ?? "Team lead" : "Unassigned",
        members: links.map((link) => ({
          name: userById.get(link.userId)?.name ?? "Member",
          role: link.isLead ? "Team lead" : "Member",
        })),
      },
      projects:
        project && project.status !== "draft" && project.status !== "archived"
          ? [
              {
                id: project.id,
                title: project.title,
                description: project.description,
                tags: project.tags,
                status: project.status,
                startDate: project.startDate,
                endDate: project.endDate,
                accentColor: project.accentColor,
                role: "contributor",
              },
            ]
          : [],
      recommendations: recs.map((rec) => ({
        fromName: userById.get(rec.fromUserId)?.name ?? "Teammate",
        message: rec.message,
        tags: rec.tags,
      })),
      includeContact: false,
      shareLabel: share.label,
    };
  }

  if (scope === "organization" && org) {
    const [rows, users, projects] = await Promise.all([
      db.collection<OrganizationMember>("org_members").find({ where: { orgId: org.id, status: "active" } }),
      db.collection<User>("users").find(),
      db.collection<Project>("projects").find({ where: { orgId: org.id } }),
    ]);
    const userById = new Map(users.map((u) => [u.id, u]));
    return {
      status: "ok",
      scope,
      ownerName: org.name,
      organization: {
        name: org.name,
        memberCount: rows.length,
        members: rows.slice(0, 50).map((row) => ({
          name: userById.get(row.userId)?.name ?? "Member",
          role: row.role,
        })),
      },
      projects: projects
        .filter((project) => project.status !== "draft" && project.status !== "archived")
        .map((project) => ({
          id: project.id,
          title: project.title,
          description: project.description,
          tags: project.tags,
          status: project.status,
          startDate: project.startDate,
          endDate: project.endDate,
          accentColor: project.accentColor,
          role: "contributor" as const,
        })),
      recommendations: [],
      includeContact: false,
      shareLabel: share.label,
    };
  }

  const projects = (await portfolioProjectsFor(owner.id)).filter((p) => !share.hiddenProjectIds.includes(p.id));
  const recommendations = await db
    .collection<Recommendation>("recommendations")
    .find({ where: { toUserId: owner.id }, limit: 6 });
  const users = await db.collection<User>("users").find();
  const userById = new Map(users.map((u) => [u.id, u]));
  const departures = share.includeDepartures ? await privacyDeparturesFor(owner.id) : [];

  return {
    status: "ok",
    scope,
    ownerName: owner.name,
    owner: {
      id: owner.id,
      name: owner.name,
      avatarUrl: owner.avatarUrl ?? null,
      profession: owner.profession ?? null,
      bio: owner.bio ?? null,
      skills: owner.skills,
      website: owner.website ?? null,
      country: owner.country ?? null,
    },
    projects,
    recommendations: recommendations.map((rec) => ({
      fromName: userById.get(rec.fromUserId)?.name ?? "Teammate",
      message: rec.message,
      tags: rec.tags,
    })),
    departures: departures.map((event) => ({
      scope: event.scope,
      action: event.action,
      scopeName: event.scopeName,
      reasons: event.reasons,
      note: event.note,
      createdAt: event.createdAt,
    })),
    includeContact: share.includeContact,
    contact: share.includeContact ? { email: owner.email, website: owner.website ?? null } : undefined,
    shareLabel: share.label,
  };
}

export async function requestPortfolioAccess(
  token: string,
  input: { name: string; email: string; message: string },
  viewer: User | null
): Promise<void> {
  const db = getStore();
  const share = (
    await db.collection<PortfolioShare>("portfolio_shares").find({ where: { tokenHash: hashToken(token) }, limit: 1 })
  )[0];
  if (!share || share.revokedAt) throw new AppError("This portfolio link is no longer available.", { status: 404 });
  if (!checkRateLimit(`portfolio-request:${input.email.toLowerCase()}`, 3, 60 * 60_000).ok) {
    throw new AppError("You already requested access recently. Please wait for a response.", { status: 429 });
  }
  const owner = await db.collection<User>("users").get(share.userId);
  if (!owner) throw new AppError("Portfolio owner not found.", { status: 404 });
  const now = nowIso();
  await db.collection<PortfolioAccessRequest>("portfolio_requests").insert({
    id: crypto.randomUUID(),
    shareId: share.id,
    ownerId: owner.id,
    requesterId: viewer?.id ?? null,
    requesterName: input.name.slice(0, 120),
    requesterEmail: input.email.slice(0, 200),
    message: input.message.slice(0, 1000),
    status: "pending",
    respondedAt: null,
    createdAt: now,
    updatedAt: now,
  });
  await notify({
    userId: owner.id,
    type: "portfolio_access",
    title: "New portfolio access request",
    body: `${input.name} requested access via “${share.label}”.`,
    href: "/app/portfolio",
    dedupeKey: `portfolio-req:${share.id}:${input.email.toLowerCase()}`,
  });
}

export async function respondPortfolioAccessRequest(user: User, requestId: string, approve: boolean): Promise<void> {
  const db = getStore();
  const request = await db.collection<PortfolioAccessRequest>("portfolio_requests").get(requestId);
  if (!request || request.ownerId !== user.id) throw new AppError("Request not found.", { status: 404 });
  if (request.status !== "pending") throw new AppError("This request was already handled.", { status: 409 });
  await db.collection<PortfolioAccessRequest>("portfolio_requests").update(requestId, {
    status: approve ? "approved" : "denied",
    respondedAt: nowIso(),
    updatedAt: nowIso(),
  });
  if (request.requesterId) {
    await notify({
      userId: request.requesterId,
      type: "portfolio_access",
      title: approve ? "Portfolio access approved" : "Portfolio access declined",
      body: `${user.name} ${approve ? "approved" : "declined"} your request.`,
      href: "/app/portfolio",
      dedupeKey: `portfolio-resp:${requestId}`,
    });
  }
  await logAudit({
    actor: user,
    action: approve ? "portfolio.request.approved" : "portfolio.request.denied",
    targetType: "portfolio_access_request",
    targetId: requestId,
  });
}

export async function createRecommendation(
  user: User,
  input: { projectId?: string | null; orgId?: string | null; toUserId: string; message: string; tags: string[] }
): Promise<Recommendation> {
  const db = getStore();
  if (input.toUserId === user.id) throw new AppError("You cannot recommend yourself.", { status: 422 });
  const message = input.message.trim();
  if (message.length < 20) throw new AppError("Write at least a sentence so it is meaningful.", { status: 422 });

  let projectId: string | null = null;
  let orgId: string | null = null;
  if (input.projectId) {
    const membership = (
      await db
        .collection<ProjectMember>("project_members")
        .find({ where: { projectId: input.projectId, userId: user.id, status: "active" }, limit: 1 })
    )[0];
    if (!membership) throw new AppError("You need to be on this project to recommend someone.", { status: 403 });
    const target = (
      await db
        .collection<ProjectMember>("project_members")
        .find({ where: { projectId: input.projectId, userId: input.toUserId, status: "active" }, limit: 1 })
    )[0];
    if (!target) throw new AppError("That person is not an active member of this project.", { status: 404 });
    projectId = input.projectId;
  } else if (input.orgId) {
    if (!user.orgId || user.orgId !== input.orgId) throw new AppError("You are not in this organization.", { status: 403 });
    if (!["owner", "admin", "supervisor"].includes(user.orgRole ?? "")) {
      throw new AppError("Only organization owners, admins and supervisors can recommend members.", { status: 403 });
    }
    const target = (
      await db
        .collection<OrganizationMember>("org_members")
        .find({ where: { orgId: input.orgId, userId: input.toUserId, status: "active" }, limit: 1 })
    )[0];
    if (!target) throw new AppError("That person is not an active organization member.", { status: 404 });
    orgId = input.orgId;
  } else {
    throw new AppError("Choose a shared project or organization.", { status: 422 });
  }

  const now = nowIso();
  const recommendation: Recommendation = {
    id: crypto.randomUUID(),
    projectId,
    orgId,
    fromUserId: user.id,
    toUserId: input.toUserId,
    message: message.slice(0, 1000),
    tags: input.tags.map((t) => t.slice(0, 40)).slice(0, 6),
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Recommendation>("recommendations").insert(recommendation);
  await notify({
    userId: input.toUserId,
    type: "system",
    title: "New recommendation",
    body: `${user.name} recommended your work.`,
    href: "/app/portfolio",
    dedupeKey: `rec:${recommendation.id}`,
  });
  return recommendation;
}

export async function recommendTeam(
  user: User,
  input: { projectId: string; teamId: string; message: string; tags: string[] }
): Promise<Recommendation> {
  const db = getStore();
  const team = await db.collection<Team>("teams").get(input.teamId);
  if (!team || team.projectId !== input.projectId) throw new AppError("Team not found.", { status: 404 });
  const project = await db.collection<Project>("projects").get(input.projectId);
  const membership = (
    await db
      .collection<ProjectMember>("project_members")
      .find({ where: { projectId: input.projectId, userId: user.id, status: "active" }, limit: 1 })
  )[0];
  const allowed = membership && ["owner", "manager", "lead"].includes(membership.role);
  if (!allowed) throw new AppError("Only the project owner, managers or team leads can recommend a team.", { status: 403 });
  const message = input.message.trim();
  if (message.length < 20) throw new AppError("Write at least a sentence so it is meaningful.", { status: 422 });
  const now = nowIso();
  const recommendation: Recommendation = {
    id: crypto.randomUUID(),
    projectId: input.projectId,
    orgId: project?.orgId ?? null,
    fromUserId: user.id,
    teamId: input.teamId,
    message: message.slice(0, 1000),
    tags: input.tags.map((t) => t.slice(0, 40)).slice(0, 6),
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Recommendation>("recommendations").insert(recommendation);
  if (team.leadId) {
    await notify({
      userId: team.leadId,
      type: "system",
      title: "Your team was recommended",
      body: `${user.name} recommended ${team.name}.`,
      href: "/app/portfolio",
      dedupeKey: `rec:${recommendation.id}`,
    });
  }
  return recommendation;
}

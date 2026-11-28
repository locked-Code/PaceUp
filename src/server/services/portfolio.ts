import { createHash, randomBytes } from "node:crypto";
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { notify } from "@/lib/notify";
import { logAudit } from "@/server/access";
import type {
  PortfolioAccessRequest,
  PortfolioShare,
  Project,
  ProjectMember,
  Recommendation,
  User,
} from "@/lib/types";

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
  tokenPreview: string;
  requiresAuth: boolean;
  includeContact: boolean;
  expiresAt: string | null;
  revokedAt: string | null;
  views: number;
  hiddenCount: number;
  createdAt: string;
}

export interface PortfolioRecommendationView extends Recommendation {
  fromName: string;
}

export interface PortfolioData {
  projects: PortfolioProjectView[];
  shares: PortfolioShareSummary[];
  recommendations: PortfolioRecommendationView[];
  requests: (PortfolioAccessRequest & { shareLabel: string })[];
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
  const [projects, shares, recommendations, requests, users] = await Promise.all([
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
  ]);
  const userById = new Map(users.map((u) => [u.id, u]));
  const shareById = new Map(shares.map((s) => [s.id, s]));

  return {
    projects,
    shares: shares.map((share) => ({
      id: share.id,
      label: share.label,
      tokenPreview: share.tokenPreview,
      requiresAuth: share.requiresAuth,
      includeContact: share.includeContact,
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
    requiresAuth: boolean;
    includeContact: boolean;
    expiresInDays?: number | null;
    hiddenProjectIds: string[];
  }
): Promise<CreatedShare> {
  if (!checkRateLimit(`portfolio-share:${user.id}`, 10, 60 * 60_000).ok) {
    throw new AppError("Too many share links created recently. Try again later.", { status: 429 });
  }
  const db = getStore();
  const allowed = new Set((await portfolioProjectsFor(user.id)).map((p) => p.id));
  const hidden = input.hiddenProjectIds.filter((id) => allowed.has(id));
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
    tokenHash: hashToken(token),
    tokenPreview: token.slice(-6),
    label,
    requiresAuth: input.requiresAuth,
    passcodeHash: null,
    expiresAt,
    revokedAt: null,
    views: 0,
    includeContact: input.includeContact,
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
    meta: { requiresAuth: share.requiresAuth, expiresAt },
  });
  return {
    token,
    share: {
      id: share.id,
      label,
      tokenPreview: share.tokenPreview,
      requiresAuth: share.requiresAuth,
      includeContact: share.includeContact,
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
  ownerName?: string;
  owner?: Pick<User, "id" | "name" | "avatarUrl" | "profession" | "bio" | "skills" | "website" | "country">;
  projects?: PortfolioProjectView[];
  recommendations?: { fromName: string; message: string; tags: string[] }[];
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
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
    return { status: "expired", ownerName: (await db.collection<User>("users").get(share.userId))?.name };
  }
  const owner = await db.collection<User>("users").get(share.userId);
  if (!owner || owner.status === "deleted") return { status: "not_found" };

  if (share.requiresAuth && !viewer) {
    return { status: "auth_required", ownerName: owner.name, shareLabel: share.label };
  }

  const projects = (await portfolioProjectsFor(owner.id)).filter((p) => !share.hiddenProjectIds.includes(p.id));
  const recommendations = await db
    .collection<Recommendation>("recommendations")
    .find({ where: { toUserId: owner.id }, limit: 6 });
  const users = await db.collection<User>("users").find();
  const userById = new Map(users.map((u) => [u.id, u]));

  await db.collection<PortfolioShare>("portfolio_shares").update(share.id, {
    views: (share.views ?? 0) + 1,
    updatedAt: nowIso(),
  });

  return {
    status: "ok",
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
  input: { projectId: string; toUserId: string; message: string; tags: string[] }
): Promise<Recommendation> {
  const db = getStore();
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
  if (target.userId === user.id) throw new AppError("You cannot recommend yourself.", { status: 422 });
  const message = input.message.trim();
  if (message.length < 20) throw new AppError("Write at least a sentence so it is meaningful.", { status: 422 });
  const now = nowIso();
  const recommendation: Recommendation = {
    id: crypto.randomUUID(),
    projectId: input.projectId,
    fromUserId: user.id,
    toUserId: target.userId,
    message: message.slice(0, 1000),
    tags: input.tags.map((t) => t.slice(0, 40)).slice(0, 6),
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Recommendation>("recommendations").insert(recommendation);
  await notify({
    userId: target.userId,
    type: "system",
    title: "New recommendation",
    body: `${user.name} recommended your work on a shared project.`,
    href: "/app/portfolio",
    dedupeKey: `rec:${recommendation.id}`,
  });
  return recommendation;
}

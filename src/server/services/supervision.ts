import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { logAudit } from "@/server/access";
import { getEntitlements } from "@/server/entitlements";
import { listUserProjects } from "@/server/services/projects";
import type {
  Organization,
  OrganizationMember,
  Project,
  SupervisionLink,
  SupervisionSession,
  User,
} from "@/lib/types";

export interface SupervisionPerson {
  linkId: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  scope: "institution" | "standalone";
  projectIds: string[];
  projectTitles: string[];
  note: string | null;
  since: string;
}

export interface SupervisionSessionView extends SupervisionSession {
  supervisorName: string;
  superviseeName: string;
}

export interface SupervisionWorkspace {
  entitled: boolean;
  planSlug: string;
  scope: "institution" | "standalone" | null;
  isSupervisor: boolean;
  supervisees: SupervisionPerson[];
  supervisors: SupervisionPerson[];
  sessions: SupervisionSessionView[];
  limit: number;
  projects: Array<{ id: string; title: string }>;
}

function normalizedRole(org: Organization | null, membership: OrganizationMember | null, user: User): boolean {
  if (!org) return false;
  return (
    org.plan === "institution" &&
    (org.ownerId === user.id || membership?.role === "owner" || membership?.role === "admin" || membership?.role === "supervisor" || membership?.kind === "lecturer")
  );
}

export async function getSupervisionWorkspace(user: User): Promise<SupervisionWorkspace> {
  const ctx = await getEntitlements(user);
  const entitled = ctx.plan.entitlements.supervision;
  const db = getStore();
  const org = ctx.org;
  const membership = org
    ? (await db.collection<OrganizationMember>("org_members").find({ where: { orgId: org.id, userId: user.id }, limit: 1 }))[0] ?? null
    : null;
  const inInstitution = normalizedRole(org, membership, user);
  const scope: "institution" | "standalone" | null = inInstitution
    ? "institution"
    : entitled && ctx.plan.slug === "supervision"
      ? "standalone"
      : null;

  const links = await db
    .collection<SupervisionLink>("supervision_links")
    .find({ where: { status: "active" } });
  const mine = links.filter((link) => link.supervisorId === user.id || link.superviseeId === user.id);
  const userIds = Array.from(new Set(mine.flatMap((link) => [link.supervisorId, link.superviseeId])));
  const users = userIds.length ? await db.collection<User>("users").find() : [];
  const userById = new Map(users.map((row) => [row.id, row]));
  const projects: Project[] = await listUserProjects(user.id);
  const projectById = new Map(projects.map((row) => [row.id, row]));

  function toPerson(link: SupervisionLink, otherId: string): SupervisionPerson {
    const other = userById.get(otherId);
    return {
      linkId: link.id,
      userId: otherId,
      name: other?.name ?? "Member",
      email: other?.email ?? "",
      avatarUrl: other?.avatarUrl ?? null,
      scope: link.scope,
      projectIds: link.projectIds ?? [],
      projectTitles: (link.projectIds ?? []).map((id) => projectById.get(id)?.title ?? "Project").slice(0, 8),
      note: link.note ?? null,
      since: link.createdAt,
    };
  }

  const sessions = await db.collection<SupervisionSession>("supervision_sessions").find();
  const mineSessions = sessions
    .filter((row) => row.supervisorId === user.id || row.superviseeId === user.id)
    .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))
    .slice(0, 60)
    .map((row) => ({
      ...row,
      supervisorName: userById.get(row.supervisorId)?.name ?? "Supervisor",
      superviseeName: userById.get(row.superviseeId)?.name ?? "Supervisee",
    }));

  return {
    entitled,
    planSlug: ctx.plan.slug,
    scope,
    isSupervisor: scope !== null,
    supervisees: mine.filter((link) => link.supervisorId === user.id).map((link) => toPerson(link, link.superviseeId)),
    supervisors: mine.filter((link) => link.superviseeId === user.id).map((link) => toPerson(link, link.supervisorId)),
    sessions: mineSessions,
    limit: ctx.plan.limits.supervisees ?? 10,
    projects: projects.slice(0, 40).map((project) => ({ id: project.id, title: project.title })),
  };
}

export async function createSupervisionLink(
  user: User,
  input: { email: string; projectIds?: string[]; note?: string }
): Promise<SupervisionLink> {
  const ctx = await getEntitlements(user);
  if (!ctx.plan.entitlements.supervision) {
    throw new AppError("Supervision needs the Supervision plan or an Institution plan.", { status: 403 });
  }
  const db = getStore();
  const email = input.email.trim().toLowerCase();
  const users = await db.collection<User>("users").find({ where: { email }, limit: 1 });
  const supervisee = users[0];
  if (!supervisee) throw new AppError("No PaceUp account uses that email yet. Ask them to register first.", { status: 404 });
  if (supervisee.id === user.id) throw new AppError("You cannot supervise yourself.", { status: 422 });
  if (supervisee.status !== "active" || supervisee.deletedAt) throw new AppError("That account is not active.", { status: 409 });

  const org = ctx.org;
  const membership = org
    ? (await db.collection<OrganizationMember>("org_members").find({ where: { orgId: org.id, userId: user.id }, limit: 1 }))[0] ?? null
    : null;
  const inInstitution = normalizedRole(org, membership, user);
  const scope: SupervisionLink["scope"] = inInstitution ? "institution" : "standalone";
  if (inInstitution) {
    const targetMembership = (
      await db.collection<OrganizationMember>("org_members").find({ where: { orgId: org!.id, userId: supervisee.id, status: "active" }, limit: 1 })
    )[0];
    if (!targetMembership) throw new AppError("That person is not an active member of this institution.", { status: 403 });
  }

  const existing = await db
    .collection<SupervisionLink>("supervision_links")
    .find({ where: { supervisorId: user.id, superviseeId: supervisee.id, status: "active" }, limit: 1 });
  if (existing[0]) throw new AppError("You already supervise this person.", { status: 409 });

  const activeCount = (
    await db.collection<SupervisionLink>("supervision_links").find({ where: { supervisorId: user.id, status: "active" } })
  ).length;
  if (activeCount >= (ctx.plan.limits.supervisees ?? 10)) {
    throw new AppError(`Your plan covers ${ctx.plan.limits.supervisees ?? 10} supervisees. End a link or upgrade to add more.`, { status: 422 });
  }

  const allowedProjectIds = new Set((await listUserProjects(user.id)).map((project) => project.id));
  const projectIds = (input.projectIds ?? []).filter((id) => allowedProjectIds.has(id)).slice(0, 20);
  const now = nowIso();
  const link: SupervisionLink = {
    id: crypto.randomUUID(),
    orgId: inInstitution ? org!.id : null,
    supervisorId: user.id,
    superviseeId: supervisee.id,
    scope,
    cohortId: null,
    projectIds,
    status: "active",
    note: input.note?.trim().slice(0, 300) || null,
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<SupervisionLink>("supervision_links").insert(link);
  await notify({
    userId: supervisee.id,
    type: "supervision",
    title: `${user.name} is now your supervisor`,
    body: input.note?.trim() ? input.note.trim().slice(0, 200) : `You can see shared sessions and notes in Supervision.`,
    href: "/app/supervision",
    actorId: user.id,
  });
  await logAudit({ actor: user, action: "supervision.link_created", targetType: "user", targetId: supervisee.id, meta: { scope } });
  return link;
}

export async function endSupervisionLink(user: User, linkId: string): Promise<void> {
  const db = getStore();
  const link = await db.collection<SupervisionLink>("supervision_links").get(linkId);
  if (!link) throw new AppError("Supervision link not found.", { status: 404 });
  if (link.supervisorId !== user.id && link.superviseeId !== user.id) {
    throw new AppError("You are not part of this supervision link.", { status: 403 });
  }
  await db.collection<SupervisionLink>("supervision_links").update(linkId, { status: "ended", updatedAt: nowIso() });
  const other = link.supervisorId === user.id ? link.superviseeId : link.supervisorId;
  await notify({
    userId: other,
    type: "supervision",
    title: "Supervision ended",
    body: `${user.name} ended the supervision link. Past sessions stay in your history.`,
    href: "/app/supervision",
    actorId: user.id,
  });
  await logAudit({ actor: user, action: "supervision.link_ended", targetType: "user", targetId: other });
}

async function loadOwnedLink(user: User, linkId: string, role: "supervisor" | "supervisee"): Promise<SupervisionLink> {
  const link = await getStore().collection<SupervisionLink>("supervision_links").get(linkId);
  if (!link) throw new AppError("Supervision link not found.", { status: 404 });
  if (link.status !== "active") throw new AppError("This supervision link has ended.", { status: 409 });
  if (role === "supervisor" && link.supervisorId !== user.id) throw new AppError("Only the supervisor can do that.", { status: 403 });
  if (role === "supervisee" && link.superviseeId !== user.id) throw new AppError("Only the supervisee can do that.", { status: 403 });
  return link;
}

export async function scheduleSupervisionSession(
  user: User,
  input: { linkId: string; title: string; agenda?: string; scheduledAt: string; durationMinutes?: number }
): Promise<SupervisionSession> {
  const link = await loadOwnedLink(user, input.linkId, "supervisor");
  const when = new Date(input.scheduledAt);
  if (Number.isNaN(when.getTime())) throw new AppError("Choose a valid date and time.", { status: 422 });
  const now = nowIso();
  const session: SupervisionSession = {
    id: crypto.randomUUID(),
    linkId: link.id,
    orgId: link.orgId ?? null,
    supervisorId: link.supervisorId,
    superviseeId: link.superviseeId,
    title: input.title.trim().slice(0, 120),
    agenda: (input.agenda ?? "").trim().slice(0, 1000),
    notes: null,
    scheduledAt: when.toISOString(),
    durationMinutes: Math.max(15, Math.min(240, Math.round(input.durationMinutes ?? 45))),
    status: "scheduled",
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<SupervisionSession>("supervision_sessions").insert(session);
  await notify({
    userId: link.superviseeId,
    type: "supervision",
    title: "Supervision session scheduled",
    body: `${user.name} scheduled “${session.title}” for ${when.toLocaleString()}.`,
    href: "/app/supervision",
    actorId: user.id,
    dedupeKey: `supervision-session:${session.id}`,
  });
  return session;
}

export async function completeSupervisionSession(
  user: User,
  sessionId: string,
  input: { notes: string; summary?: string }
): Promise<void> {
  const db = getStore();
  const session = await db.collection<SupervisionSession>("supervision_sessions").get(sessionId);
  if (!session) throw new AppError("Session not found.", { status: 404 });
  if (session.supervisorId !== user.id) throw new AppError("Only the supervisor can close a session.", { status: 403 });
  const notes = input.notes.trim().slice(0, 4000);
  if (!notes) throw new AppError("Add session notes before closing it.", { status: 422 });
  const now = nowIso();
  await db.collection<SupervisionSession>("supervision_sessions").update(sessionId, {
    status: "completed",
    notes,
    completedAt: now,
    updatedAt: now,
  });
  await notify({
    userId: session.superviseeId,
    type: "supervision",
    title: "Session notes are ready",
    body: `${user.name} closed “${session.title}”. Review and acknowledge the notes.`,
    href: "/app/supervision",
    actorId: user.id,
    dedupeKey: `supervision-complete:${sessionId}`,
  });
}

export async function acknowledgeSupervisionSession(user: User, sessionId: string): Promise<void> {
  const db = getStore();
  const session = await db.collection<SupervisionSession>("supervision_sessions").get(sessionId);
  if (!session) throw new AppError("Session not found.", { status: 404 });
  if (session.superviseeId !== user.id) throw new AppError("Only the supervisee can acknowledge this session.", { status: 403 });
  if (session.status !== "completed") throw new AppError("Notes are not ready yet.", { status: 409 });
  const now = nowIso();
  await db.collection<SupervisionSession>("supervision_sessions").update(sessionId, {
    status: "acknowledged",
    acknowledgedAt: now,
    updatedAt: now,
  });
  await notify({
    userId: session.supervisorId,
    type: "supervision",
    title: "Session notes acknowledged",
    body: `${user.name} acknowledged the notes for “${session.title}”.`,
    href: "/app/supervision",
    actorId: user.id,
    dedupeKey: `supervision-ack:${sessionId}`,
  });
}

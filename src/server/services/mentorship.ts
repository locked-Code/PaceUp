import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { notify } from "@/lib/notify";
import { nowIso } from "@/lib/utils";
import type { Mentorship, MentorshipCheckIn, MentorshipStatus, Organization, User } from "@/lib/types";
import { logAudit } from "@/server/access";

export interface MentorshipRow {
  mentorship: Mentorship;
  mentorName: string;
  menteeName: string;
  checkIns: MentorshipCheckIn[];
  checkInAuthorNames: Record<string, string>;
}

export interface MentorshipOverview {
  rows: MentorshipRow[];
  canManage: boolean;
}

async function orgFor(user: User): Promise<Organization | null> {
  if (!user.orgId) return null;
  const org = await getStore().collection<Organization>("organizations").get(user.orgId);
  return org && org.plan === "organization" ? org : null;
}

export function isOrgManager(org: Organization, user: User): boolean {
  return org.ownerId === user.id || user.orgRole === "owner" || user.orgRole === "admin";
}

export async function getMentorshipOverview(user: User): Promise<MentorshipOverview> {
  const org = await orgFor(user);
  if (!org) return { rows: [], canManage: false };
  const db = getStore();
  const canManage = isOrgManager(org, user);
  const all = await db.collection<Mentorship>("mentorships").find({ where: { orgId: org.id } });
  const visible = canManage ? all : all.filter((row) => row.mentorId === user.id || row.menteeId === user.id);
  visible.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (visible.length === 0) return { rows: [], canManage };

  const userIds = Array.from(new Set(visible.flatMap((row) => [row.mentorId, row.menteeId])));
  const users = await Promise.all(userIds.map((id) => db.collection<User>("users").get(id)));
  const nameById = new Map(users.filter((u): u is User => Boolean(u)).map((u) => [u.id, u.name]));

  const checkIns = await db
    .collection<MentorshipCheckIn>("mentorship_checkins")
    .find({
      where: { mentorshipId: { op: "in", value: visible.map((row) => row.id).slice(0, 30) } },
      orderBy: { field: "createdAt", direction: "desc" },
    });
  const byMentorship = new Map<string, MentorshipCheckIn[]>();
  for (const checkIn of checkIns) {
    byMentorship.set(checkIn.mentorshipId, [...(byMentorship.get(checkIn.mentorshipId) ?? []), checkIn]);
  }

  return {
    canManage,
    rows: visible.map((mentorship) => ({
      mentorship,
      mentorName: nameById.get(mentorship.mentorId) ?? "Mentor",
      menteeName: nameById.get(mentorship.menteeId) ?? "Mentee",
      checkIns: (byMentorship.get(mentorship.id) ?? []).slice(0, 5),
      checkInAuthorNames: Object.fromEntries(
        (byMentorship.get(mentorship.id) ?? [])
          .map((checkIn) => [checkIn.authorId, nameById.get(checkIn.authorId) ?? "Member"])
      ),
    })),
  };
}

export async function createMentorship(
  user: User,
  input: { mentorId: string; menteeId: string; focus: string; goals: string[] }
): Promise<Mentorship> {
  const org = await orgFor(user);
  if (!org) throw new AppError("Mentorship is available inside organizations.", { status: 400 });
  if (!isOrgManager(org, user)) throw new AppError("Only organization owners and admins can pair mentors.", { status: 403 });
  if (input.mentorId === input.menteeId) throw new AppError("A member cannot mentor themselves.", { status: 422 });
  const members = await getStore()
    .collection("users")
    .find({ where: { id: { op: "in", value: org.memberIds.slice(0, 30) } } });
  const ids = new Set(members.map((member) => (member as { id: string }).id));
  if (!ids.has(input.mentorId) || !ids.has(input.menteeId)) {
    throw new AppError("Both people must be active organization members.", { status: 422 });
  }
  const focus = input.focus.trim().slice(0, 200);
  if (!focus) throw new AppError("Describe the mentorship focus.", { status: 422 });
  const goals = input.goals.map((goal) => goal.trim()).filter(Boolean).slice(0, 8);
  const now = nowIso();
  const mentorship: Mentorship = {
    id: crypto.randomUUID(),
    orgId: org.id,
    mentorId: input.mentorId,
    menteeId: input.menteeId,
    focus,
    goals,
    status: "active",
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<Mentorship>("mentorships").insert(mentorship);
  await notify({
    userId: input.mentorId,
    type: "system",
    title: "You were paired as a mentor",
    body: `${user.name} paired you with a teammate. Focus: ${focus}`,
    href: "/app/organization",
    actorId: user.id,
  });
  await notify({
    userId: input.menteeId,
    type: "system",
    title: "You have a mentor",
    body: `Focus: ${focus}`,
    href: "/app/organization",
    actorId: user.id,
  });
  await logAudit({
    actor: user,
    action: "mentorship.created",
    targetType: "mentorship",
    targetId: mentorship.id,
    meta: { orgId: org.id, mentorId: input.mentorId, menteeId: input.menteeId },
  });
  return mentorship;
}

async function requireMentorship(user: User, mentorshipId: string): Promise<{ mentorship: Mentorship; org: Organization }> {
  const org = await orgFor(user);
  if (!org) throw new AppError("Mentorship is available inside organizations.", { status: 400 });
  const mentorship = await getStore().collection<Mentorship>("mentorships").get(mentorshipId);
  if (!mentorship || mentorship.orgId !== org.id) throw new AppError("Mentorship not found.", { status: 404 });
  const participant = mentorship.mentorId === user.id || mentorship.menteeId === user.id;
  if (!participant && !isOrgManager(org, user)) throw new AppError("You cannot access this mentorship.", { status: 403 });
  return { mentorship, org };
}

export async function addMentorshipCheckIn(
  user: User,
  mentorshipId: string,
  input: { note: string; rating: number | null }
): Promise<MentorshipCheckIn> {
  const { mentorship, org } = await requireMentorship(user, mentorshipId);
  if (mentorship.status === "completed") throw new AppError("This mentorship has been completed.", { status: 409 });
  const note = input.note.trim().slice(0, 2000);
  if (!note) throw new AppError("Write a short check-in note.", { status: 422 });
  const rating = input.rating == null ? null : Math.min(5, Math.max(1, Math.round(input.rating)));
  const now = nowIso();
  const checkIn: MentorshipCheckIn = {
    id: crypto.randomUUID(),
    mentorshipId,
    orgId: org.id,
    authorId: user.id,
    note,
    rating,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<MentorshipCheckIn>("mentorship_checkins").insert(checkIn);
  const other = mentorship.mentorId === user.id ? mentorship.menteeId : mentorship.mentorId;
  await notify({
    userId: other,
    type: "system",
    title: "New mentorship check-in",
    body: note.slice(0, 160),
    href: "/app/organization",
    actorId: user.id,
  });
  return checkIn;
}

export async function setMentorshipStatus(user: User, mentorshipId: string, status: MentorshipStatus): Promise<void> {
  const { mentorship } = await requireMentorship(user, mentorshipId);
  await getStore().collection<Mentorship>("mentorships").update(mentorshipId, { status, updatedAt: nowIso() });
  await logAudit({
    actor: user,
    action: `mentorship.${status}`,
    targetType: "mentorship",
    targetId: mentorshipId,
    meta: { orgId: mentorship.orgId },
  });
}

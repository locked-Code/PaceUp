import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import type { LedgerEntry, LedgerKind, ProjectRating, User } from "@/lib/types";
import { logAudit, requireProjectAccess } from "@/server/access";

const LEADERSHIP = ["owner", "manager", "lead"];

export interface ProjectBudgetView {
  canManage: boolean;
  entries: LedgerEntry[];
  totals: { investment: number; expense: number; revenue: number };
  rating: { average: number | null; count: number; mine: ProjectRating | null };
}

export async function getProjectBudget(user: User, projectId: string): Promise<ProjectBudgetView> {
  const { membership } = await requireProjectAccess(projectId, user, "project.view");
  const canManage = LEADERSHIP.includes(membership.role);
  const db = getStore();
  const [entries, ratings] = await Promise.all([
    canManage
      ? db.collection<LedgerEntry>("ledger_entries").find({
          where: { projectId },
          orderBy: { field: "occurredAt", direction: "desc" },
          limit: 200,
        })
      : Promise.resolve([]),
    db.collection<ProjectRating>("project_ratings").find({ where: { projectId }, limit: 500 }),
  ]);
  const totals = { investment: 0, expense: 0, revenue: 0 };
  for (const entry of entries) totals[entry.kind] += entry.amountCents;
  const average = ratings.length ? ratings.reduce((sum, row) => sum + row.score, 0) / ratings.length : null;
  return {
    canManage,
    entries,
    totals,
    rating: {
      average,
      count: ratings.length,
      mine: ratings.find((row) => row.userId === user.id) ?? null,
    },
  };
}

export async function addLedgerEntry(
  user: User,
  projectId: string,
  input: { kind: LedgerKind; amountCents: number; note: string; occurredAt: string }
): Promise<LedgerEntry> {
  const { membership } = await requireProjectAccess(projectId, user, "project.view");
  if (!LEADERSHIP.includes(membership.role)) {
    throw new AppError("Only the project owner, managers and leads can record money movements.", { status: 403 });
  }
  const note = input.note.trim().slice(0, 500);
  if (note.length < 3) throw new AppError("Add a short description for the entry.", { status: 422 });
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new AppError("Enter an amount greater than zero.", { status: 422 });
  }
  const now = nowIso();
  const entry: LedgerEntry = {
    id: crypto.randomUUID(),
    projectId,
    kind: input.kind,
    amountCents: input.amountCents,
    note,
    occurredAt: input.occurredAt || now.slice(0, 10),
    createdBy: user.id,
    createdByName: user.name,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<LedgerEntry>("ledger_entries").insert(entry);
  await logAudit({
    actor: user,
    action: "budget.entry.create",
    targetType: "project",
    targetId: projectId,
    meta: { kind: entry.kind, amountCents: entry.amountCents },
  });
  return entry;
}

export async function deleteLedgerEntry(user: User, projectId: string, entryId: string): Promise<void> {
  const { membership } = await requireProjectAccess(projectId, user, "project.view");
  const db = getStore();
  const entry = await db.collection<LedgerEntry>("ledger_entries").get(entryId);
  if (!entry || entry.projectId !== projectId) throw new AppError("Entry not found.", { status: 404 });
  const manager = ["owner", "manager"].includes(membership.role);
  if (entry.createdBy !== user.id && !manager) {
    throw new AppError("Only the person who recorded it, the owner or a manager can delete this entry.", { status: 403 });
  }
  await db.collection<LedgerEntry>("ledger_entries").remove(entryId);
  await logAudit({
    actor: user,
    action: "budget.entry.delete",
    targetType: "project",
    targetId: projectId,
    meta: { entryId, kind: entry.kind, amountCents: entry.amountCents },
  });
}

export async function rateProject(
  user: User,
  projectId: string,
  input: { score: number; comment: string | null }
): Promise<ProjectRating> {
  await requireProjectAccess(projectId, user, "project.view");
  const score = Math.min(5, Math.max(1, Math.round(input.score)));
  const db = getStore();
  const existing = await db
    .collection<ProjectRating>("project_ratings")
    .find({ where: { projectId, userId: user.id }, limit: 1 });
  const now = nowIso();
  if (existing[0]) {
    const updated = await db
      .collection<ProjectRating>("project_ratings")
      .update(existing[0].id, { score, comment: input.comment?.slice(0, 500) ?? null, updatedAt: now });
    return updated ?? existing[0];
  }
  const rating: ProjectRating = {
    id: crypto.randomUUID(),
    projectId,
    userId: user.id,
    score,
    comment: input.comment?.slice(0, 500) ?? null,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<ProjectRating>("project_ratings").insert(rating);
  return rating;
}

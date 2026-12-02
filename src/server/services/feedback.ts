import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { notify } from "@/lib/notify";
import { nowIso } from "@/lib/utils";
import type { FeedbackAnswer, FeedbackEntry, FeedbackKind, User } from "@/lib/types";
import { logAudit } from "@/server/access";
import { canManagePage, requireAdminArea } from "@/server/admin-access";

export interface FeedbackSubmission {
  kind: FeedbackKind;
  rating: number | null;
  answers: FeedbackAnswer[];
  message: string;
  name?: string;
  email?: string;
}

export async function submitFeedback(actor: User | null, input: FeedbackSubmission): Promise<FeedbackEntry> {
  if (!actor && (!input.name || !input.email)) {
    throw new AppError("Add your name and email so we can reply.", { status: 422 });
  }
  const now = nowIso();
  const entry: FeedbackEntry = {
    id: crypto.randomUUID(),
    userId: actor?.id ?? null,
    name: actor?.name ?? input.name!.trim(),
    email: actor?.email ?? input.email!.trim(),
    kind: input.kind,
    rating: input.rating,
    answers: input.answers.slice(0, 8),
    message: input.message.trim(),
    status: "received",
    adminNote: null,
    acknowledgedAt: null,
    acknowledgedBy: null,
    resolvedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<FeedbackEntry>("feedback").insert(entry);
  return entry;
}

export async function listMyFeedback(userId: string): Promise<FeedbackEntry[]> {
  return getStore()
    .collection<FeedbackEntry>("feedback")
    .find({ where: { userId }, orderBy: { field: "createdAt", direction: "desc" }, limit: 50 });
}

export async function listAllFeedback(filter: { status?: string; kind?: string; q?: string } = {}): Promise<FeedbackEntry[]> {
  await requireAdminArea();
  const rows = await getStore()
    .collection<FeedbackEntry>("feedback")
    .find({ orderBy: { field: "createdAt", direction: "desc" }, limit: 400 });
  const needle = filter.q?.trim().toLowerCase();
  return rows.filter((entry) => {
    if (filter.status && filter.status !== "all" && entry.status !== filter.status) return false;
    if (filter.kind && filter.kind !== "all" && entry.kind !== filter.kind) return false;
    if (needle && !`${entry.name} ${entry.email} ${entry.message}`.toLowerCase().includes(needle)) return false;
    return true;
  });
}

export async function setFeedbackStatus(
  actor: User,
  feedbackId: string,
  status: FeedbackEntry["status"],
  note: string
): Promise<FeedbackEntry> {
  const { access } = await requireAdminArea();
  if (!canManagePage(access, "feedback")) {
    throw new AppError("You need manage access to the feedback page to update entries.", { status: 403 });
  }
  const db = getStore();
  const existing = await db.collection<FeedbackEntry>("feedback").get(feedbackId);
  if (!existing) throw new AppError("Feedback entry not found.", { status: 404 });

  const now = nowIso();
  const resolved = status === "done" || status === "canceled";
  const updated = (await db.collection<FeedbackEntry>("feedback").update(feedbackId, {
    status,
    adminNote: note.trim() ? note.trim().slice(0, 1000) : existing.adminNote ?? null,
    acknowledgedAt: existing.acknowledgedAt ?? now,
    acknowledgedBy: existing.acknowledgedBy ?? actor.id,
    resolvedAt: resolved ? now : null,
    updatedAt: now,
  }))!;

  if (existing.userId) {
    await notify({
      userId: existing.userId,
      type: "system",
      title: `Your feedback is now “${status.replace(/_/g, " ")}”`,
      body: note.trim() || "The PaceUp team reviewed the feedback you sent.",
      href: "/app/feedback",
      dedupeKey: `feedback:${feedbackId}:${status}:${now}`,
    });
  }

  await logAudit({
    actor,
    action: "admin.feedback.status",
    targetType: "feedback",
    targetId: feedbackId,
    meta: { status },
  });
  return updated;
}

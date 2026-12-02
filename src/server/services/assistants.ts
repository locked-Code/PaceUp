import { createHash } from "node:crypto";
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { notify } from "@/lib/notify";
import { nowIso } from "@/lib/utils";
import type { AdminGrant, PlatformSettings, User } from "@/lib/types";
import { logAudit } from "@/server/access";
import { requireSuperAdminAction } from "@/server/admin-access";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_TTL_MS = 14 * 86_400_000;

function randomCode(length = 8): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

function hashCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

import { ADMIN_CONTENT_PAGES, type AdminContentPage as AdminPage } from "@/lib/constants";
import { GRANTABLE_ADMIN_PAGES, type AdminPageKey, type AdminPageMode } from "@/lib/admin-pages";

export interface AssistantPageGrant {
  page: AdminPageKey;
  mode: AdminPageMode;
}

export interface AssistantInput {
  email: string;
  pages: { page: string; mode: AdminPageMode }[];
  readOnly: boolean;
}

function normalisePages(input: { page: string; mode: AdminPageMode }[]): AssistantPageGrant[] {
  const allowed = new Set<string>(GRANTABLE_ADMIN_PAGES.map((page) => page.key));
  const merged = new Map<AdminPageKey, AdminPageMode>();
  for (const row of input) {
    if (!allowed.has(row.page)) continue;
    const page = row.page as AdminPageKey;
    if (merged.get(page) !== "manage") merged.set(page, row.mode === "manage" ? "manage" : "view");
  }
  return Array.from(merged, ([page, mode]) => ({ page, mode }));
}

/** Legacy columns stay populated so older guards keep working. */
function legacyFields(pages: AssistantPageGrant[]) {
  return {
    contentPages: pages.some((row) => row.page === "cms") ? [...ADMIN_CONTENT_PAGES] as AdminPage[] : [],
    canMonitor: pages.some((row) => ["overview", "users", "audit"].includes(row.page)),
    canReplySupport: pages.some((row) => row.page === "support" && row.mode === "manage"),
  };
}

async function assistantLimit(): Promise<number> {
  const settings = await getStore().collection<PlatformSettings>("platform_settings").get("platform");
  // Assistants are unlimited by default; an explicit finite cap can still be set.
  const configured = settings?.assistantLimit;
  return typeof configured === "number" && configured > 0 ? configured : Number.POSITIVE_INFINITY;
}

export async function listAssistantGrants(): Promise<AdminGrant[]> {
  return getStore()
    .collection<AdminGrant>("admin_grants")
    .find({ orderBy: { field: "createdAt", direction: "desc" } });
}

export async function inviteAssistant(
  actor: User,
  input: AssistantInput
): Promise<{ grant: AdminGrant; code?: string }> {
  await requireSuperAdminAction();
  const email = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new AppError("Enter a valid email address.", { status: 422 });
  const pages = normalisePages(input.pages);
  if (!pages.length) {
    throw new AppError("Give the assistant access to at least one page.", { status: 422 });
  }

  const db = getStore();
  const users = await db.collection<User>("users").find({ where: { emailNormalized: email }, limit: 1 });
  const target = users[0] ?? null;
  if (target?.role === "admin") throw new AppError("This account is already a super admin.", { status: 409 });

  const existing = await db
    .collection<AdminGrant>("admin_grants")
    .find({ where: { email, status: { op: "!=", value: "revoked" } }, limit: 1 });
  if (existing.length) throw new AppError("That email already has an assistant grant.", { status: 409 });

  const active = await db
    .collection<AdminGrant>("admin_grants")
    .find({ where: { status: "active" } });
  if (active.length >= (await assistantLimit())) {
    throw new AppError("The assistant limit is reached. Revoke a grant before adding another assistant.", { status: 409 });
  }

  const now = nowIso();
  const code = target ? undefined : randomCode(8);
  const grant: AdminGrant = {
    id: crypto.randomUUID(),
    userId: target?.id ?? ("" as string),
    email,
    invitedBy: actor.id,
    pages,
    ...legacyFields(pages),
    readOnly: input.readOnly,
    status: target ? "active" : "invited",
    codeHash: code ? hashCode(code) : null,
    codePreview: code ? code.slice(-4) : null,
    codeExpiresAt: code ? new Date(Date.now() + CODE_TTL_MS).toISOString() : null,
    acceptedAt: target ? now : null,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<AdminGrant>("admin_grants").insert(grant);

  if (target) {
    await notify({
      userId: target.id,
      type: "system",
      title: "You now have admin dashboard access",
      body: `${actor.name} added you as an assistant admin. Open the admin area to see your assigned pages.`,
      href: "/app/admin",
      dedupeKey: `assistant:${grant.id}`,
    });
  }
  await logAudit({
    actor,
    action: "admin.assistant.invite",
    targetType: "admin_grant",
    targetId: grant.id,
    meta: { email, pages, readOnly: input.readOnly },
  });
  return { grant, code };
}

export async function updateAssistantGrant(
  actor: User,
  grantId: string,
  input: Omit<AssistantInput, "email">
): Promise<AdminGrant> {
  await requireSuperAdminAction();
  const db = getStore();
  const grant = await db.collection<AdminGrant>("admin_grants").get(grantId);
  if (!grant) throw new AppError("Assistant grant not found.", { status: 404 });
  const pages = normalisePages(input.pages);
  if (!pages.length) throw new AppError("Give the assistant access to at least one page.", { status: 422 });
  const updated = (await db.collection<AdminGrant>("admin_grants").update(grantId, {
    pages,
    ...legacyFields(pages),
    readOnly: input.readOnly,
    updatedAt: nowIso(),
  }))!;
  await logAudit({
    actor,
    action: "admin.assistant.update",
    targetType: "admin_grant",
    targetId: grantId,
    meta: { pages, readOnly: input.readOnly },
  });
  return updated;
}

export async function revokeAssistant(actor: User, grantId: string): Promise<void> {
  await requireSuperAdminAction();
  const db = getStore();
  const grant = await db.collection<AdminGrant>("admin_grants").get(grantId);
  if (!grant) throw new AppError("Assistant grant not found.", { status: 404 });
  await db.collection<AdminGrant>("admin_grants").update(grantId, {
    status: "revoked",
    codeHash: null,
    updatedAt: nowIso(),
  });
  if (grant.userId) {
    await notify({
      userId: grant.userId,
      type: "system",
      title: "Admin dashboard access removed",
      body: "Your assistant admin permissions were revoked.",
    });
  }
  await logAudit({ actor, action: "admin.assistant.revoke", targetType: "admin_grant", targetId: grantId });
}

export async function redeemAssistantCode(user: User, rawCode: string): Promise<AdminGrant> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) throw new AppError("Enter the 8-character assistant code.", { status: 422 });
  const db = getStore();
  const rows = await db
    .collection<AdminGrant>("admin_grants")
    .find({ where: { codeHash: hashCode(code), status: "invited" }, limit: 1 });
  const grant = rows[0];
  if (!grant) throw new AppError("That code is not valid, has expired, or was already used.", { status: 404 });
  if (grant.codeExpiresAt && new Date(grant.codeExpiresAt).getTime() < Date.now()) {
    throw new AppError("That code has expired. Ask the super admin for a new invitation.", { status: 410 });
  }
  if (grant.email !== user.emailNormalized && grant.email !== user.email.toLowerCase()) {
    throw new AppError("This invitation was issued to a different email address.", { status: 403 });
  }
  const now = nowIso();
  const updated = (await db.collection<AdminGrant>("admin_grants").update(grant.id, {
    userId: user.id,
    status: "active",
    acceptedAt: now,
    codeHash: null,
    updatedAt: now,
  }))!;
  await logAudit({
    actor: user,
    action: "admin.assistant.accept",
    targetType: "admin_grant",
    targetId: grant.id,
  });
  return updated;
}
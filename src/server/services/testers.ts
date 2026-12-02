import { getStore } from "@/lib/db";
import { hashToken } from "@/lib/auth/tokens";
import { nowIso } from "@/lib/utils";
import { AppError } from "@/lib/errors";
import type { TesterInvite, User } from "@/lib/types";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(): string {
  let raw = "";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  for (const byte of bytes) raw += ALPHABET[byte % ALPHABET.length];
  return `PT-${raw.slice(0, 4)}-${raw.slice(4)}`;
}

function normalize(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export interface TesterInviteView {
  id: string;
  codePreview: string;
  emailHint: string | null;
  status: "available" | "used" | "revoked";
  usedAt: string | null;
  usedByName: string | null;
  createdAt: string;
}

export interface CreatedTesterInvite {
  id: string;
  code: string;
  emailHint: string | null;
}

export async function createTesterInvites(
  actor: User,
  input: { count: number; emailHint?: string | null }
): Promise<CreatedTesterInvite[]> {
  const db = getStore();
  const invites = db.collection<TesterInvite>("tester_invites");
  const existing = await invites.find();
  const active = existing.filter((invite) => !invite.usedBy && !invite.revokedAt);
  const limit = 5;
  const count = Math.max(1, Math.min(3, Math.floor(input.count)));
  if (active.length + count > limit) {
    throw new AppError(
      `Only ${limit} tester codes can be active at once. Revoke unused codes or wait until testers register.`,
      { status: 409, code: "tester_limit" }
    );
  }
  const now = nowIso();
  const created: CreatedTesterInvite[] = [];
  for (let index = 0; index < count; index += 1) {
    const code = randomCode();
    const invite: TesterInvite = {
      id: crypto.randomUUID(),
      codeHash: hashToken(normalize(code)),
      codePreview: code.slice(-4),
      createdBy: actor.id,
      emailHint: input.emailHint?.trim().toLowerCase() || null,
      usedBy: null,
      usedAt: null,
      revokedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await invites.insert(invite);
    created.push({ id: invite.id, code, emailHint: invite.emailHint ?? null });
  }
  return created;
}

export async function listTesterInvites(): Promise<TesterInviteView[]> {
  const db = getStore();
  const [invites, users] = await Promise.all([
    db.collection<TesterInvite>("tester_invites").find({ orderBy: { field: "createdAt", direction: "desc" } }),
    db.collection<User>("users").find(),
  ]);
  const nameById = new Map(users.map((user) => [user.id, user.name]));
  return invites.map((invite) => ({
    id: invite.id,
    codePreview: invite.codePreview,
    emailHint: invite.emailHint ?? null,
    status: invite.revokedAt ? "revoked" : invite.usedBy ? "used" : "available",
    usedAt: invite.usedAt ?? null,
    usedByName: invite.usedBy ? nameById.get(invite.usedBy) ?? "Tester" : null,
    createdAt: invite.createdAt,
  }));
}

export async function revokeTesterInvite(inviteId: string): Promise<void> {
  const invites = getStore().collection<TesterInvite>("tester_invites");
  const invite = await invites.get(inviteId);
  if (!invite) throw new AppError("Tester code not found.", { status: 404 });
  if (invite.usedBy) throw new AppError("This code was already used. Suspend the tester's account instead.", { status: 409 });
  if (invite.revokedAt) return;
  await invites.update(inviteId, { revokedAt: nowIso(), updatedAt: nowIso() });
}

export async function redeemTesterCode(code: string, userId: string): Promise<TesterInvite> {
  const invites = getStore().collection<TesterInvite>("tester_invites");
  const rows = await invites.find({ where: { codeHash: hashToken(normalize(code)) }, limit: 1 });
  const invite = rows[0];
  if (!invite || invite.revokedAt) {
    throw new AppError("That tester code is not valid. Check it with the platform admin.", {
      status: 400,
      code: "tester_code_invalid",
    });
  }
  if (invite.usedBy) {
    throw new AppError("That tester code has already been used.", { status: 409, code: "tester_code_used" });
  }
  const now = nowIso();
  await invites.update(invite.id, { usedBy: userId, usedAt: now, updatedAt: now });
  return { ...invite, usedBy: userId, usedAt: now };
}

export async function validateTesterCode(code: string): Promise<void> {
  const rows = await getStore()
    .collection<TesterInvite>("tester_invites")
    .find({ where: { codeHash: hashToken(normalize(code)) }, limit: 1 });
  const invite = rows[0];
  if (!invite || invite.revokedAt || invite.usedBy) {
    throw new AppError("That tester code is not valid or has already been used.", {
      status: 400,
      code: "tester_code_invalid",
    });
  }
}
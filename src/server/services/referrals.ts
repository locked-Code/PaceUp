import { getStore } from "@/lib/db";
import { nowIso } from "@/lib/utils";
import type { Plan, PlatformSettings, Referral, Subscription, User } from "@/lib/types";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeCode(): string {
  let out = "";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  for (const byte of bytes) out += ALPHABET[byte % ALPHABET.length];
  return out;
}

export async function ensureReferralCode(user: User): Promise<string> {
  if (user.referralCode) return user.referralCode;
  const users = getStore().collection<User>("users");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = makeCode();
    const taken = await users.find({ where: { referralCode: code }, limit: 1 });
    if (taken.length) continue;
    await users.update(user.id, { referralCode: code, updatedAt: nowIso() });
    return code;
  }
  throw new Error("Could not allocate a referral code.");
}

/**
 * A referral qualifies after the referred account makes its first paid
 * purchase. The reward vests only after the refund window has passed.
 */
export async function qualifyReferral(referredUserId: string, plan: Plan): Promise<void> {
  if (!plan.isPremium) return;
  const rows = await getStore()
    .collection<Referral>("referrals")
    .find({ where: { referredUserId, status: "pending" }, limit: 1 });
  const referral = rows[0];
  if (!referral) return;
  const settings = await getStore().collection<PlatformSettings>("platform_settings").get("platform");
  const windowDays = Math.max(0, settings?.refundWindowDays ?? 7);
  const now = new Date();
  await getStore().collection<Referral>("referrals").update(referral.id, {
    status: "qualified",
    qualifiedAt: now.toISOString(),
    vestsAt: new Date(now.getTime() + windowDays * 86_400_000).toISOString(),
    updatedAt: now.toISOString(),
  });
}

/**
 * Turns qualified referrals into credit days on the referrer's account.
 * Runs lazily (billing page and renewal checkpoints) because there is no
 * always-on scheduler on this deployment.
 */
export async function vestReferrals(referrerId?: string): Promise<number> {
  const db = getStore();
  const rows = await db
    .collection<Referral>("referrals")
    .find({ where: referrerId ? { referrerId, status: "qualified" } : { status: "qualified" } });
  let vested = 0;
  for (const referral of rows) {
    if (!referral.vestsAt || new Date(referral.vestsAt).getTime() > Date.now()) continue;
    const referrer = await db.collection<User>("users").get(referral.referrerId);
    if (!referrer) continue;
    const sub = await db
      .collection<Subscription>("subscriptions")
      .find({ where: { userId: referrer.id, status: "active" }, limit: 1 });
    const alreadyPaid = Boolean(sub[0]);
    const days = alreadyPaid ? 2 : 1;
    await db.collection<Referral>("referrals").update(referral.id, {
      status: "vested",
      daysEarned: days,
      updatedAt: nowIso(),
    });
    await db.collection<User>("users").update(referrer.id, {
      referralDaysEarned: (referrer.referralDaysEarned ?? 0) + days,
      referralDaysAvailable: (referrer.referralDaysAvailable ?? 0) + days,
      updatedAt: nowIso(),
    });
    vested += 1;
  }
  return vested;
}

/**
 * Applies banked referral days when a paid period ends. The extra days are
 * added to the renewal period and never clawed back once applied.
 */
export async function applyReferralDays(subscription: Subscription, user: User): Promise<{ subscription: Subscription; daysApplied: number }> {
  const available = Math.max(0, user.referralDaysAvailable ?? 0);
  if (available === 0) return { subscription, daysApplied: 0 };
  const days = Math.min(available, 90);
  const end = new Date(subscription.currentPeriodEnd);
  end.setUTCDate(end.getUTCDate() + days);
  const updated = (await getStore().collection<Subscription>("subscriptions").update(subscription.id, {
    currentPeriodEnd: end.toISOString(),
    creditDays: (subscription.creditDays ?? 0) + days,
    updatedAt: nowIso(),
  }))!;
  await getStore().collection<User>("users").update(user.id, {
    referralDaysAvailable: available - days,
    updatedAt: nowIso(),
  });
  return { subscription: updated, daysApplied: days };
}

export async function linkReferral(newUser: User, code: string): Promise<void> {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(normalized)) return;
  const referrerRows = await getStore()
    .collection<User>("users")
    .find({ where: { referralCode: normalized }, limit: 1 });
  const referrer = referrerRows[0];
  if (!referrer || referrer.id === newUser.id) return;
  const now = nowIso();
  const referral: Referral = {
    id: crypto.randomUUID(),
    referrerId: referrer.id,
    referredUserId: newUser.id,
    code: normalized,
    status: "pending",
    daysEarned: 0,
    qualifiedAt: null,
    vestsAt: null,
    appliedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<Referral>("referrals").insert(referral);
  await getStore().collection<User>("users").update(newUser.id, { referredBy: referrer.id, updatedAt: now });
}
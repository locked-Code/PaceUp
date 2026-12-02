import { cookies } from "next/headers";
import { getStore } from "@/lib/db";
import { nowIso } from "@/lib/utils";
import type { DeviceRecord, Plan, PlatformSettings, Subscription, TrialRecord, User } from "@/lib/types";

export const DEVICE_COOKIE = "paceup_device";

export const REQUIRED_POLICIES = ["terms", "privacy", "security", "billing", "refunds"] as const;
export type PolicyKey = (typeof REQUIRED_POLICIES)[number];

export async function getDeviceId(): Promise<string> {
  const store = await cookies();
  const existing = store.get(DEVICE_COOKIE)?.value;
  if (existing && /^[a-zA-Z0-9_-]{16,80}$/.test(existing)) return existing;
  const deviceId = crypto.randomUUID();
  store.set({
    name: DEVICE_COOKIE,
    value: deviceId,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365 * 2,
  });
  return deviceId;
}

async function settings(): Promise<PlatformSettings | null> {
  return getStore().collection<PlatformSettings>("platform_settings").get("platform");
}

export async function deviceTrialUsed(deviceId: string): Promise<boolean> {
  const rows = await getStore().collection<TrialRecord>("trials").find({ where: { deviceId }, limit: 1 });
  return rows.length > 0;
}

export async function trialForUser(userId: string): Promise<TrialRecord | null> {
  const rows = await getStore()
    .collection<TrialRecord>("trials")
    .find({ where: { userId }, orderBy: { field: "createdAt", direction: "desc" }, limit: 1 });
  return rows[0] ?? null;
}

export async function startTrial(
  user: User,
  deviceId: string,
  options?: { force?: boolean }
): Promise<{ started: boolean; trial: TrialRecord | null }> {
  const alreadyUsed = !options?.force && (await deviceTrialUsed(deviceId));
  if (alreadyUsed) {
    await registerDevice(user, deviceId, false);
    return { started: false, trial: null };
  }
  const config = await settings();
  const days = Math.max(1, config?.trialDays ?? 7);
  const now = new Date();
  const trial: TrialRecord = {
    id: crypto.randomUUID(),
    userId: user.id,
    deviceId,
    emailNormalized: user.emailNormalized,
    startedAt: now.toISOString(),
    endsAt: new Date(now.getTime() + days * 86_400_000).toISOString(),
    projectCreations: 0,
    revokedAt: null,
    convertedAt: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  await getStore().collection<TrialRecord>("trials").insert(trial);

  const freePlans = await getStore().collection<Plan>("plan_definitions").find({ where: { slug: "free" }, limit: 1 });
  const free = freePlans[0];
  if (free) {
    const subscription: Subscription = {
      id: crypto.randomUUID(),
      userId: user.id,
      planId: free.id,
      planSlug: free.slug,
      interval: "monthly",
      status: "trialing",
      currentPeriodStart: trial.startedAt,
      currentPeriodEnd: trial.endsAt,
      cancelAtPeriodEnd: true,
      canceledAt: null,
      trialEndsAt: trial.endsAt,
      provider: "trial",
      lastPaymentId: null,
      createdAt: trial.startedAt,
      updatedAt: trial.startedAt,
    };
    await getStore().collection<Subscription>("subscriptions").insert(subscription);
  }
  await registerDevice(user, deviceId, false);
  return { started: true, trial };
}

export async function registerDevice(user: User, deviceId: string, paying: boolean): Promise<DeviceRecord> {
  const db = getStore();
  const devices = db.collection<DeviceRecord>("devices");
  const rows = await devices.find({ where: { deviceId, userId: user.id }, limit: 1 });
  const now = nowIso();
  if (rows[0]) {
    return (await devices.update(rows[0].id, { lastSeenAt: now, paying, updatedAt: now }))!;
  }
  const record: DeviceRecord = {
    id: crypto.randomUUID(),
    deviceId,
    userId: user.id,
    emailNormalized: user.emailNormalized,
    firstSeenAt: now,
    lastSeenAt: now,
    userAgent: null,
    ipHash: null,
    paying,
    blockedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  return devices.insert(record);
}

export async function deviceHasBlockedAccount(deviceId: string): Promise<boolean> {
  const rows = await getStore().collection<DeviceRecord>("devices").find({ where: { deviceId } });
  if (!rows.some((row) => row.blockedAt)) return false;
  const users = getStore().collection<User>("users");
  for (const row of rows) {
    const user = await users.get(row.userId);
    if (user && user.status !== "active") return true;
  }
  return false;
}

export async function markDevicePaying(userId: string, deviceId: string | null | undefined): Promise<void> {
  if (!deviceId) return;
  const rows = await getStore()
    .collection<DeviceRecord>("devices")
    .find({ where: { deviceId, userId }, limit: 1 });
  if (rows[0]) {
    await getStore()
      .collection<DeviceRecord>("devices")
      .update(rows[0].id, { paying: true, updatedAt: nowIso() });
  }
}

export async function incrementTrialProjectCount(userId: string): Promise<void> {
  const trial = await trialForUser(userId);
  if (!trial) return;
  await getStore()
    .collection<TrialRecord>("trials")
    .update(trial.id, { projectCreations: (trial.projectCreations ?? 0) + 1, updatedAt: nowIso() });
}

export function policyAcceptanceRecord(): Record<string, string> {
  const now = nowIso();
  return Object.fromEntries(REQUIRED_POLICIES.map((key) => [key, now]));
}
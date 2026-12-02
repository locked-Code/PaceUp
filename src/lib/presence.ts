import { getStore } from "@/lib/db";
import type { ProjectMember } from "@/lib/types";
import { nowIso } from "@/lib/utils";

/** A member counts as online while their last heartbeat is inside this window. */
export const PRESENCE_WINDOW_MS = 120_000;

const OFFLINE_AT = "1970-01-01T00:00:00.000Z";
const MIN_WRITE_GAP_MS = 20_000;

interface PresenceDoc {
  id: string;
  userId: string;
  lastSeenAt: string;
}

function presence() {
  return getStore().collection<PresenceDoc>("presence");
}

export async function touchPresence(userId: string): Promise<void> {
  const collection = presence();
  const existing = await collection.get(userId);
  if (existing && Date.now() - Date.parse(existing.lastSeenAt) < MIN_WRITE_GAP_MS) return;
  await collection.upsert({ id: userId, userId, lastSeenAt: nowIso() });
}

export async function markPresenceOffline(userId: string): Promise<void> {
  await presence().update(userId, { lastSeenAt: OFFLINE_AT });
}

function chunk<T>(values: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < values.length; i += size) groups.push(values.slice(i, i + size));
  return groups;
}

/**
 * Ids of everyone who shares at least one active project with the viewer.
 * Presence is only ever exposed inside that set.
 */
export async function coMemberIds(userId: string): Promise<string[]> {
  const store = getStore();
  const mine = await store.collection<ProjectMember>("project_members").find({ where: { userId } });
  const projectIds = [...new Set(mine.filter((m) => m.status === "active").map((m) => m.projectId))];
  const ids = new Set<string>([userId]);

  for (const group of chunk(projectIds, 10)) {
    const rows = await store
      .collection<ProjectMember>("project_members")
      .find({ where: { projectId: { op: "in", value: group } } });
    for (const row of rows) {
      if (row.status === "active") ids.add(row.userId);
    }
  }

  return [...ids];
}

export async function onlineCoMemberIds(userId: string): Promise<string[]> {
  const cutoff = new Date(Date.now() - PRESENCE_WINDOW_MS).toISOString();
  const [coIds, rows] = await Promise.all([
    coMemberIds(userId),
    presence().find({ where: { lastSeenAt: { op: ">=", value: cutoff } }, limit: 500 }),
  ]);
  const online = new Set(rows.map((row) => row.userId));
  return coIds.filter((id) => online.has(id));
}
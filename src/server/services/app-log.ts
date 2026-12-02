import { getStore } from "@/lib/db";
import { nowIso } from "@/lib/utils";
import type { AppLog, AppLogCategory, AppLogStatus } from "@/lib/types";

const COLLECTION = "app_logs";
const MAX_PER_USER = 1_000;
const TRIM_EVERY = 50;
const insertsByUser = new Map<string, number>();

export interface LogAppEventInput {
  userId: string;
  userEmail?: string | null;
  category: AppLogCategory;
  action: string;
  status?: AppLogStatus;
  summary: string;
  path?: string | null;
  meta?: Record<string, unknown>;
}

function clean(value: string, max: number): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export async function logAppEvent(input: LogAppEventInput): Promise<void> {
  const now = nowIso();
  const entry: AppLog = {
    id: crypto.randomUUID(),
    userId: input.userId,
    userEmail: input.userEmail ?? null,
    category: input.category,
    action: clean(input.action, 80) || "event",
    status: input.status ?? "info",
    summary: clean(input.summary, 300),
    path: input.path ? clean(input.path, 200) : null,
    meta: input.meta ?? {},
    createdAt: now,
    updatedAt: now,
  };
  const store = getStore().collection<AppLog>(COLLECTION);
  await store.insert(entry);

  const count = (insertsByUser.get(input.userId) ?? 0) + 1;
  insertsByUser.set(input.userId, count);
  if (count % TRIM_EVERY !== 0) return;
  const rows = await store.find({ where: { userId: input.userId } });
  if (rows.length > MAX_PER_USER) {
    const overflow = rows
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(0, rows.length - MAX_PER_USER);
    for (const row of overflow) await store.remove(row.id);
  }
}

export interface ListLogsOptions {
  category?: AppLogCategory | "all";
  before?: string | null;
  limit?: number;
}

export async function listUserLogs(userId: string, options: ListLogsOptions = {}): Promise<AppLog[]> {
  const rows = await getStore().collection<AppLog>(COLLECTION).find({ where: { userId } });
  return applyFilters(rows, options);
}

export async function listAllLogs(options: ListLogsOptions = {}): Promise<AppLog[]> {
  const rows = await getStore().collection<AppLog>(COLLECTION).find();
  return applyFilters(rows, options);
}

function applyFilters(rows: AppLog[], options: ListLogsOptions): AppLog[] {
  const limit = Math.min(Math.max(options.limit ?? 100, 1), 300);
  return rows
    .filter((row) => (options.category && options.category !== "all" ? row.category === options.category : true))
    .filter((row) => (options.before ? row.createdAt < options.before : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

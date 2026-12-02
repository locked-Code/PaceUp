import fs from "node:fs/promises";
import path from "node:path";
import type {
  Collection,
  CollectionName,
  DataStore,
  FindQuery,
  OrderByClause,
  WhereClause,
} from "./types";

/**
 * Local persistent document store (development / single-node deployments).
 * Data is kept in a JSON file and mutated under a serialized write lock.
 * Not intended for horizontally scaled production use — use the Firestore
 * driver there (see ./firestore.ts).
 */

interface DbFile {
  version: 1;
  tables: Record<string, Record<string, { id: string } & Record<string, any>>>;
}

interface LocalState {
  data: DbFile;
  loaded: boolean;
  loading?: Promise<void>;
  writeChain: Promise<void>;
  lock: Promise<void>;
}

const globalKey = "__paceupLocalStoreV1";

function state(): LocalState {
  const g = globalThis as unknown as Record<string, LocalState | undefined>;
  if (!g[globalKey]) {
    g[globalKey] = {
      data: { version: 1, tables: {} },
      loaded: false,
      writeChain: Promise.resolve(),
      lock: Promise.resolve(),
    };
  }
  return g[globalKey]!;
}

export function dataDir(): string {
  return path.resolve(process.cwd(), process.env.DATA_DIR || ".data");
}

export function filePath(relative: string): string {
  return path.join(dataDir(), relative);
}

export async function ensureDataDir(): Promise<void> {
  await fs.mkdir(dataDir(), { recursive: true });
}

async function load(): Promise<void> {
  const s = state();
  if (s.loaded) return;
  if (s.loading) return s.loading;
  s.loading = (async () => {
    await ensureDataDir();
    const dbPath = filePath("db.json");
    try {
      const raw = await fs.readFile(dbPath, "utf8");
      const parsed = JSON.parse(raw) as DbFile;
      if (parsed && parsed.version === 1 && parsed.tables) s.data = parsed;
    } catch (err: any) {
      if (err?.code !== "ENOENT") {
        // Back up corrupt state rather than silently discarding it.
        try {
          await fs.copyFile(dbPath, `${dbPath}.corrupt-${Date.now()}`);
        } catch {
          /* noop */
        }
        console.error("[paceup:db] Failed to read local database, starting empty:", err?.message);
      }
    }
    s.loaded = true;
  })();
  return s.loading;
}

// OneDrive sync and Windows antivirus briefly lock db.json during a replace,
// and other processes (seed scripts, tests) may write concurrently. Retry the
// atomic rename instead of failing the whole mutation.
const RETRYABLE_RENAME_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);

async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (err: any) {
      if (!RETRYABLE_RENAME_CODES.has(err?.code) || attempt >= 9) throw err;
      await new Promise((resolve) => setTimeout(resolve, 40 * (attempt + 1)));
    }
  }
}

async function persist(): Promise<void> {
  const s = state();
  const write = s.writeChain.then(async () => {
    await ensureDataDir();
    const dbPath = filePath("db.json");
    const tmp = `${dbPath}.${process.pid}.${Math.random().toString(36).slice(2, 10)}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(s.data), "utf8");
    try {
      await renameWithRetry(tmp, dbPath);
    } catch (err) {
      await fs.unlink(tmp).catch(() => undefined);
      throw err;
    }
  });
  // Keep the chain usable after a failed write so later saves still run.
  s.writeChain = write.catch(() => undefined);
  return write;
}

/** Serialize a read-modify-write sequence across the local store. */
export async function withDataLock<T>(fn: () => Promise<T>): Promise<T> {
  const s = state();
  let release!: () => void;
  const wait = new Promise<void>((res) => (release = res));
  const previous = s.lock;
  s.lock = previous.then(() => wait);
  await previous;
  try {
    return await fn();
  } finally {
    release();
  }
}

function resolveFilter(raw: unknown): { op: string; value: unknown } {
  if (raw && typeof raw === "object" && !Array.isArray(raw) && "op" in (raw as any)) {
    const r = raw as { op: string; value: unknown };
    return { op: r.op, value: r.value };
  }
  return { op: "==", value: raw };
}

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || a === undefined) return b === null || b === undefined;
  if (b === null || b === undefined) return false;
  if (a instanceof Date && typeof b === "string") return a.getTime() === new Date(b).getTime();
  return false;
}

function matches(doc: Record<string, any>, where?: WhereClause): boolean {
  if (!where) return true;
  for (const [field, raw] of Object.entries(where)) {
    const { op, value } = resolveFilter(raw);
    const actual = doc[field];
    switch (op) {
      case "==":
        if (!equal(actual, value)) return false;
        break;
      case "!=":
        if (equal(actual, value)) return false;
        break;
      case "in":
        if (!Array.isArray(value) || !value.some((v) => equal(actual, v))) return false;
        break;
      case "not_in":
        if (Array.isArray(value) && value.some((v) => equal(actual, v))) return false;
        break;
      case "<":
        if (actual === undefined || actual === null || !((actual as any) < (value as any))) return false;
        break;
      case "<=":
        if (actual === undefined || actual === null || !((actual as any) <= (value as any))) return false;
        break;
      case ">":
        if (actual === undefined || actual === null || !((actual as any) > (value as any))) return false;
        break;
      case ">=":
        if (actual === undefined || actual === null || !((actual as any) >= (value as any))) return false;
        break;
      case "array_contains":
        if (!Array.isArray(actual) || !actual.some((v) => equal(v, value))) return false;
        break;
      case "array_contains_any":
        if (!Array.isArray(actual) || !Array.isArray(value) || !value.some((v) => actual.some((a) => equal(a, v))))
          return false;
        break;
      default:
        return false;
    }
  }
  return true;
}

function compareValues(a: any, b: any): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return -1;
  if (b === undefined || b === null) return 1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return a === b ? 0 : a ? 1 : -1;
  return String(a).localeCompare(String(b));
}

function normalizeOrder(orderBy?: FindQuery["orderBy"]): OrderByClause[] {
  if (!orderBy) return [];
  return Array.isArray(orderBy) ? orderBy : [orderBy];
}

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

class LocalCollection<T = Record<string, any>> implements Collection<T> {
  constructor(private name: CollectionName) {}

  private table(): Record<string, any> {
    const s = state();
    s.data.tables[this.name] ??= {};
    return s.data.tables[this.name];
  }

  async get(id: string): Promise<T | null> {
    await load();
    const doc = this.table()[id];
    return doc ? (JSON.parse(JSON.stringify(doc)) as T) : null;
  }

  async insert(doc: T & { id: string }): Promise<T> {
    await load();
    const table = this.table();
    if (table[doc.id]) throw new Error(`[db] Duplicate id ${doc.id} in ${this.name}`);
    table[doc.id] = JSON.parse(JSON.stringify(stripUndefined(doc)));
    await persist();
    return JSON.parse(JSON.stringify(table[doc.id]));
  }

  async update(id: string, patch: Record<string, unknown>): Promise<T | null> {
    await load();
    const table = this.table();
    if (!table[id]) return null;
    table[id] = { ...table[id], ...stripUndefined(patch) };
    await persist();
    return JSON.parse(JSON.stringify(table[id]));
  }

  async upsert(doc: T & { id: string }): Promise<T> {
    await load();
    const table = this.table();
    table[doc.id] = { ...(table[doc.id] ?? {}), ...JSON.parse(JSON.stringify(stripUndefined(doc))) };
    await persist();
    return JSON.parse(JSON.stringify(table[doc.id]));
  }

  async remove(id: string): Promise<void> {
    await load();
    const table = this.table();
    if (!table[id]) return;
    delete table[id];
    await persist();
  }

  async find(query?: FindQuery): Promise<T[]> {
    await load();
    const rows = Object.values(this.table()).filter((doc) => matches(doc, query?.where));
    const orders = normalizeOrder(query?.orderBy);
    if (orders.length) {
      rows.sort((a, b) => {
        for (const o of orders) {
          const cmp = compareValues(a[o.field], b[o.field]);
          if (cmp !== 0) return o.direction === "desc" ? -cmp : cmp;
        }
        return 0;
      });
    }
    const offset = query?.offset ?? 0;
    const limited = query?.limit !== undefined ? rows.slice(offset, offset + query.limit) : rows.slice(offset);
    return JSON.parse(JSON.stringify(limited));
  }

  async count(query?: FindQuery): Promise<number> {
    await load();
    if (!query?.where) return Object.keys(this.table()).length;
    return Object.values(this.table()).filter((doc) => matches(doc, query.where)).length;
  }
}

export class LocalStore implements DataStore {
  collection<T = Record<string, any>>(name: CollectionName): Collection<T> {
    return new LocalCollection<T>(name);
  }
}

export function resetLocalStateForTests(): void {
  const g = globalThis as unknown as Record<string, LocalState | undefined>;
  delete g[globalKey];
}

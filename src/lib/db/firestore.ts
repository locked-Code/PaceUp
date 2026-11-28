import type {
  Collection,
  CollectionName,
  DataStore,
  FindQuery,
  FilterOp,
} from "./types";

/**
 * Firebase Firestore driver (Admin SDK).
 * Mirrors the local driver's collection API. Uses server-side credentials
 * only — no privileged keys ever reach the browser.
 *
 * Composite indexes for multi-filter queries are provided in
 * firestore.indexes.json. Single-inequality + orderBy queries may require
 * additional indexes; Firestore returns a console link when one is missing.
 */

function privateKey(): string | undefined {
  const raw = process.env.FIREBASE_PRIVATE_KEY;
  return raw ? raw.replace(/\\n/g, "\n") : undefined;
}

async function getFirestore() {
  const { getApps, initializeApp, cert, applicationDefault } = await import("firebase-admin/app");
  const { getFirestore: adminFirestore } = await import("firebase-admin/firestore");

  const apps = getApps();
  if (!apps.length) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const key = privateKey();
    if (!projectId) {
      throw new Error("FIREBASE_PROJECT_ID is required when PACEUP_BACKEND=firestore");
    }
    initializeApp(
      key && clientEmail
        ? { credential: cert({ projectId, clientEmail, privateKey: key }), projectId }
        : { credential: applicationDefault(), projectId }
    );
  }
  const db = adminFirestore();
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch {
    /* already applied */
  }
  return db;
}

const OP_MAP: Record<FilterOp, any> = {
  "==": "==",
  "!=": "!=",
  in: "in",
  not_in: "not-in",
  "<": "<",
  "<=": "<=",
  ">": ">",
  ">=": ">=",
  array_contains: "array-contains",
  array_contains_any: "array-contains-any",
};

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

function toDoc<T>(snap: any): T | null {
  if (!snap.exists) return null;
  return { ...(snap.data() as any), id: snap.id } as T;
}

class FirestoreCollection<T = Record<string, any>> implements Collection<T> {
  constructor(private name: CollectionName) {}

  private async ref(id: string) {
    const db = await getFirestore();
    return db.collection(this.name).doc(id);
  }

  private async collectionRef() {
    const db = await getFirestore();
    return db.collection(this.name);
  }

  async get(id: string): Promise<T | null> {
    const ref = await this.ref(id);
    return toDoc<T>(await ref.get());
  }

  async insert(doc: T & { id: string }): Promise<T> {
    const ref = await this.ref(doc.id);
    const data = { ...(doc as Record<string, unknown>) };
    delete data.id;
    await ref.set(stripUndefined(data));
    return doc;
  }

  async update(id: string, patch: Record<string, unknown>): Promise<T | null> {
    const ref = await this.ref(id);
    try {
      await ref.update(stripUndefined(patch));
      return toDoc<T>(await ref.get());
    } catch (err: any) {
      if (err?.code === 5 || /NOT_FOUND/.test(String(err?.message))) return null;
      throw err;
    }
  }

  async upsert(doc: T & { id: string }): Promise<T> {
    const ref = await this.ref(doc.id);
    const data = { ...(doc as Record<string, unknown>) };
    delete data.id;
    await ref.set(stripUndefined(data), { merge: true });
    return doc;
  }

  async remove(id: string): Promise<void> {
    const ref = await this.ref(id);
    await ref.delete();
  }

  private async buildQuery(query?: FindQuery) {
    let q: any = await this.collectionRef();
    if (query?.where) {
      for (const [field, raw] of Object.entries(query.where)) {
        if (raw && typeof raw === "object" && "op" in (raw as any)) {
          const { op, value } = raw as { op: FilterOp; value: any };
          q = q.where(field, OP_MAP[op] ?? "==", value);
        } else {
          q = q.where(field, "==", raw);
        }
      }
    }
    const order = query?.orderBy
      ? Array.isArray(query.orderBy)
        ? query.orderBy
        : [query.orderBy]
      : [];
    for (const o of order) q = q.orderBy(o.field, o.direction ?? "asc");
    if (query?.offset) q = q.offset(query.offset);
    if (query?.limit !== undefined) q = q.limit(query.limit);
    return q;
  }

  async find(query?: FindQuery): Promise<T[]> {
    const q = await this.buildQuery(query);
    const snap = await q.get();
    return snap.docs.map((d: any) => toDoc<T>(d)).filter(Boolean) as T[];
  }

  async count(query?: FindQuery): Promise<number> {
    const q = await this.buildQuery({ where: query?.where });
    const snap = await q.count().get();
    return snap.data().count as number;
  }
}

export class FirestoreStore implements DataStore {
  collection<T = Record<string, any>>(name: CollectionName): Collection<T> {
    return new FirestoreCollection<T>(name);
  }
}

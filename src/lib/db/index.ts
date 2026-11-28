import type { DataStore } from "./types";
import { LocalStore } from "./local";
import { FirestoreStore } from "./firestore";

export type { DataStore, Collection, CollectionName, FindQuery } from "./types";
export { COLLECTIONS } from "./types";

const globalKey = "__paceupStore";

export function backendKind(): "local" | "firestore" {
  return process.env.PACEUP_BACKEND === "firestore" ? "firestore" : "local";
}

export function getStore(): DataStore {
  const g = globalThis as unknown as Record<string, DataStore | undefined>;
  if (!g[globalKey]) {
    g[globalKey] = backendKind() === "firestore" ? new FirestoreStore() : new LocalStore();
  }
  return g[globalKey]!;
}

export type DocumentData = Record<string, any>;

export type FilterOp =
  | "=="
  | "!="
  | "in"
  | "not_in"
  | "<"
  | "<="
  | ">"
  | ">="
  | "array_contains"
  | "array_contains_any";

export type FilterValue = unknown | { op: FilterOp; value: unknown };

export type WhereClause = Record<string, FilterValue>;

export interface OrderByClause {
  field: string;
  direction?: "asc" | "desc";
}

export interface FindQuery {
  where?: WhereClause;
  orderBy?: OrderByClause | OrderByClause[];
  limit?: number;
  offset?: number;
}

export interface Collection<T = DocumentData> {
  get(id: string): Promise<T | null>;
  insert(doc: T & { id: string }): Promise<T>;
  update(id: string, patch: Record<string, unknown>): Promise<T | null>;
  upsert(doc: T & { id: string }): Promise<T>;
  remove(id: string): Promise<void>;
  find(query?: FindQuery): Promise<T[]>;
  count(query?: FindQuery): Promise<number>;
}

export interface DataStore {
  collection<T = DocumentData>(name: CollectionName): Collection<T>;
}

export const COLLECTIONS = [
  "users",
  "projects",
  "project_members",
  "invitations",
  "phases",
  "batches",
  "tasks",
  "comments",
  "messages",
  "notifications",
  "activity",
  "resources",
  "polls",
  "votes",
  "recommendations",
  "plan_definitions",
  "storage_packages",
  "subscriptions",
  "invoices",
  "payments",
  "webhook_events",
  "storage_accounts",
  "portfolio_shares",
  "portfolio_requests",
  "support_tickets",
  "audit_logs",
  "ai_usage",
  "platform_settings",
  "outbox",
  "verification_tokens",
  "phone_otps",
  "rate_limits",
  "counters",
] as const;

export type CollectionName = (typeof COLLECTIONS)[number];

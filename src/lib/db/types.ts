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
  "organizations",
  "projects",
  "teams",
  "team_members",
  "discussions",
  "canvases",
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
  "feedback",
  "questionnaires",
  "questionnaire_responses",
  "audit_logs",
  "ai_usage",
  "platform_settings",
  "presence",
  "outbox",
  "verification_tokens",
  "phone_otps",
  "rate_limits",
  "counters",
  "trials",
  "devices",
  "referrals",
  "coupons",
  "coupon_redemptions",
  "site_content",
  "admin_grants",
  "org_members",
  "join_codes",
  "refunds",
  "cost_ledger",
  "membership_events",
  "tester_invites",
  "app_logs",
  "fx_rates",
  "personal_todos",
  "canvas_versions",
  "institution_cohorts",
  "institution_groups",
  "institution_invites",
  "supervision_links",
  "supervision_sessions",
  "direct_threads",
  "direct_messages",
  "telemetry",
  "map_markers",
  "notebooks",
  "addons",
  "addon_subscriptions",
  "resource_folders",
  "mentorships",
  "mentorship_checkins",
  "ledger_entries",
  "project_ratings",
  "exams",
  "exam_questions",
  "exam_attempts",
] as const;

export type CollectionName = (typeof COLLECTIONS)[number];

import { getStore, backendKind } from "@/lib/db";
import { COLLECTIONS, type CollectionName } from "@/lib/db/types";
import { mailConfigured, outboxSummary } from "@/lib/mail";
import { geminiConfigured } from "./ai";
import { paymentProviderStatus } from "./billing";

export interface IntegrationStatus {
  key: string;
  name: string;
  configured: boolean;
  mode: string;
  note: string;
}

export interface CollectionVolume {
  name: CollectionName;
  count: number;
}

export interface SystemHealth {
  generatedAt: string;
  backend: "local" | "firestore";
  nodeEnv: string;
  integrations: IntegrationStatus[];
  collections: CollectionVolume[];
  totalDocuments: number;
  storage: { files: number; bytes: number };
  outbox: { queued: number; failed: number; sent: number; total: number };
  indexes: { collection: string; fields: string; reason: string }[];
  guidance: { title: string; detail: string }[];
}

export async function getSystemHealth(): Promise<SystemHealth> {
  const store = getStore();
  const counts = await Promise.all(COLLECTIONS.map(async (name) => ({ name, count: await store.collection(name).count() })));
  const collections = counts.filter((row) => row.count > 0).sort((a, b) => b.count - a.count);

  const resources = await store.collection<{ sizeBytes: number }>("resources").find();
  const files = resources.filter((row) => (row.sizeBytes ?? 0) > 0);
  const storageBytes = files.reduce((sum, row) => sum + (row.sizeBytes ?? 0), 0);
  const outbox = await outboxSummary();
  const provider = paymentProviderStatus();

  const integrations: IntegrationStatus[] = [
    {
      key: "database",
      name: "Database",
      configured: backendKind() === "firestore",
      mode: backendKind(),
      note:
        backendKind() === "firestore"
          ? "Firestore Admin SDK is active. Security rules deny client reads/writes; all access goes through server actions."
          : "Local JSON store is active (.data/db.json). Fine for development; switch PACEUP_BACKEND=firestore before launch.",
    },
    {
      key: "email",
      name: "Email (Resend)",
      configured: mailConfigured(),
      mode: mailConfigured() ? "resend" : "outbox-only",
      note: mailConfigured()
        ? `Sending through Resend. ${outbox.queued} queued, ${outbox.failed} failed in the outbox.`
        : "RESEND_API_KEY is missing: messages are captured in the outbox and not delivered. Nothing is simulated.",
    },
    {
      key: "sms",
      name: "SMS (Twilio)",
      configured: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER),
      mode: process.env.TWILIO_ACCOUNT_SID ? "twilio" : "outbox-only",
      note: "Used only for one-time codes when the user chooses SMS. Falls back to the outbox when not configured.",
    },
    {
      key: "ai",
      name: "AI assistant (Gemini)",
      configured: geminiConfigured(),
      mode: geminiConfigured() ? "gemini" : "disabled",
      note: geminiConfigured()
        ? "Server-side calls only; the key never reaches the browser. Per-plan monthly request limits are enforced before each call."
        : "GEMINI_API_KEY is missing, so the assistant is disabled and reports that honestly.",
    },
    {
      key: "payments",
      name: "Payments",
      configured: provider.mode === "flutterwave",
      mode: provider.mode,
      note: provider.note,
    },
  ];

  const indexes = [
    {
      collection: "tasks",
      fields: "projectId ASC, status ASC, order ASC",
      reason: "Board columns and list ordering per project.",
    },
    {
      collection: "tasks",
      fields: "projectId ASC, assigneeIds ARRAY, dueDate ASC",
      reason: "My tasks and calendar ranges.",
    },
    {
      collection: "project_members",
      fields: "projectId ASC, userId ASC",
      reason: "Membership and capability checks on every project page load.",
    },
    {
      collection: "org_members",
      fields: "orgId ASC, status ASC",
      reason: "Institution and organization member lists and approvals.",
    },
    {
      collection: "notifications",
      fields: "userId ASC, read ASC, createdAt DESC",
      reason: "Unread badge counts and the notifications page.",
    },
    {
      collection: "messages",
      fields: "projectId ASC, createdAt DESC",
      reason: "Project chat history and unread counts.",
    },
    {
      collection: "outbox",
      fields: "status ASC, createdAt DESC",
      reason: "Admin email queue filters and flush ordering.",
    },
    {
      collection: "institution_invites",
      fields: "orgId ASC, status ASC, createdAt DESC",
      reason: "Pending invite lists per institution.",
    },
    {
      collection: "supervision_sessions",
      fields: "supervisorId ASC, scheduledAt ASC",
      reason: "Supervision timelines per supervisor.",
    },
  ];

  const guidance = [
    {
      title: "Know which backend you are on",
      detail:
        backendKind() === "firestore"
          ? "You are on Firestore. Composite indexes above must exist before those queries are used in production, otherwise Firestore rejects them with a direct link to create each index."
          : "You are on the local JSON store. It rewrites one file per write; do not use it for production traffic. Move to Firestore (PACEUP_BACKEND=firestore) before launch.",
    },
    {
      title: "Keep documents small",
      detail:
        "Firestore documents are capped at 1 MiB. Canvases keep at most 12 version snapshots, and message/comment bodies are length-limited at the boundary. Uploaded files belong in object storage (local disk or R2), never inside Firestore documents.",
    },
    {
      title: "Watch high-write collections",
      detail: `presence and rate_limits are written frequently (${counts.find((row) => row.name === "presence")?.count ?? 0} and ${
        counts.find((row) => row.name === "rate_limits")?.count ?? 0
      } documents). Add a scheduled cleanup or TTL policy for stale presence rows and expired rate-limit windows before scale increases.`,
    },
    {
      title: "Outbox growth",
      detail: `${outbox.total} outbox rows exist. Delivered rows can be archived periodically; the admin console lists the newest 300 so it stays fast. Failed rows stop retrying after 5 attempts and stay visible for inspection.`,
    },
    {
      title: "Trim what you do not read",
      detail:
        "activity, audit_logs and app_logs grow monotonically. If their counts climb into six figures, export and archive older rows instead of adding more indexes to them.",
    },
    {
      title: "Compute and hosting triggers",
      detail:
        "Start on the smallest Render tier. Upgrade when sustained memory exceeds roughly 70% or when webhook/queue latency affects checkout activation. Keep one instance until background jobs and the email flush are moved out of web requests.",
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    backend: backendKind(),
    nodeEnv: process.env.NODE_ENV ?? "development",
    integrations,
    collections,
    totalDocuments: counts.reduce((sum, row) => sum + row.count, 0),
    storage: { files: files.length, bytes: storageBytes },
    outbox,
    indexes,
    guidance,
  };
}

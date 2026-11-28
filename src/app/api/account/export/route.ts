import { NextResponse } from "next/server";
import { getCurrentUser, clientIp } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { logAudit } from "@/server/access";
import type {
  Comment,
  Invoice,
  Message,
  Notification,
  Payment,
  PortfolioShare,
  ProjectMember,
  Resource,
  Task,
} from "@/lib/types";

const STRIP_FIELDS = new Set(["passwordHash", "emailNormalized", "tokenVersion", "firebaseUid"]);

function strip<T extends Record<string, unknown>>(doc: T): Partial<T> {
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(doc)) {
    if (!STRIP_FIELDS.has(key)) copy[key] = value;
  }
  return copy as Partial<T>;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to export your data." }, { status: 401 });

  const ip = await clientIp();
  const limit = checkRateLimit(`export:${user.id}`, 3, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "You can export your data up to 3 times an hour. Try again later." },
      { status: 429 }
    );
  }

  const db = getStore();
  const [memberships, tasksAssigned, tasksCreated, comments, messages, notifications, resources, invoices, payments, shares] =
    await Promise.all([
      db.collection<ProjectMember>("project_members").find({ where: { userId: user.id } }),
      db.collection<Task>("tasks").find({ where: { assigneeIds: { op: "array_contains", value: user.id } } }),
      db.collection<Task>("tasks").find({ where: { createdBy: user.id } }),
      db.collection<Comment>("comments").find({ where: { authorId: user.id } }),
      db.collection<Message>("messages").find({ where: { authorId: user.id } }),
      db.collection<Notification>("notifications").find({ where: { userId: user.id } }),
      db.collection<Resource>("resources").find({ where: { ownerId: user.id } }),
      db.collection<Invoice>("invoices").find({ where: { userId: user.id } }),
      db.collection<Payment>("payments").find({ where: { userId: user.id } }),
      db.collection<PortfolioShare>("portfolio_shares").find({ where: { userId: user.id } }),
    ]);

  const projectIds = Array.from(new Set([...memberships.map((m) => m.projectId), ...tasksAssigned.map((t) => t.projectId)]));
  const projects = await Promise.all(projectIds.map((id) => db.collection("projects").get(id)));

  const payload = {
    exportedAt: new Date().toISOString(),
    account: strip(user as unknown as Record<string, unknown>),
    memberships: memberships.map((m) => strip(m as unknown as Record<string, unknown>)),
    projects: projects.filter(Boolean).map((p) => strip(p as unknown as Record<string, unknown>)),
    tasks: Array.from(new Map([...tasksAssigned, ...tasksCreated].map((t) => [t.id, t])).values()).map((t) =>
      strip(t as unknown as Record<string, unknown>)
    ),
    comments: comments.map((c) => strip(c as unknown as Record<string, unknown>)),
    messages: messages.map((m) => strip(m as unknown as Record<string, unknown>)),
    notifications: notifications.map((n) => strip(n as unknown as Record<string, unknown>)),
    files: resources.map((r) => ({
      id: r.id,
      title: r.title,
      kind: r.kind,
      fileName: r.fileName,
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes,
      projectId: r.projectId,
      visibility: r.visibility,
      uploadedAt: r.uploadedAt,
    })),
    billing: {
      invoices: invoices.map((i) => strip(i as unknown as Record<string, unknown>)),
      payments: payments.map((p) => strip(p as unknown as Record<string, unknown>)),
    },
    portfolioShares: shares.map((s) => ({
      id: s.id,
      label: s.label,
      tokenPreview: s.tokenPreview,
      expiresAt: s.expiresAt,
      revokedAt: s.revokedAt,
      viewCount: s.views,
      createdAt: s.createdAt,
    })),
  };

  await logAudit({ actor: user, action: "account.export", targetType: "user", targetId: user.id, ip });
  const safeName = user.email.replace(/[^\w.@-]/g, "_");

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="paceup-export-${safeName}-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}

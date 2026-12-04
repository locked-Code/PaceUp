import { getStore } from "@/lib/db";
import type { EmailKind, OutboxMessage } from "@/lib/types";
import { escapeHtml, nowIso } from "@/lib/utils";

export function appUrl(path = ""): string {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export function mailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export function smsConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER
  );
}

interface MailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  kind: EmailKind;
  meta?: Record<string, unknown>;
}

async function storeOutbox(message: Omit<OutboxMessage, "id" | "createdAt" | "updatedAt" | "status">) {
  const now = nowIso();
  await getStore()
    .collection<OutboxMessage>("outbox")
    .insert({
      ...message,
      status: "queued",
      attempts: 0,
      lastAttemptAt: null,
      error: null,
      provider: null,
      sentAt: null,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    });
}

async function deliverWithResend(input: { to: string; subject: string; html: string; text?: string }): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM ?? "PaceUp <no-reply@paceup.app>";
  if (!apiKey) return { ok: false, error: "resend_not_configured" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [input.to], subject: input.subject, html: input.html, text: input.text }),
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text();
      console.error(`[paceup:mail] Resend error ${res.status}: ${body.slice(0, 300)}`);
      return { ok: false, error: `resend_${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    console.error("[paceup:mail] Delivery failed:", err);
    return { ok: false, error: "network" };
  }
}

export async function sendMail(input: MailInput): Promise<{ delivered: boolean; queued: boolean }> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    await storeOutbox({
      channel: "email",
      to: input.to,
      subject: input.subject,
      body: input.html,
      kind: input.kind,
      meta: input.meta,
    });
    console.info(`[paceup:mail] ${input.kind} → ${input.to} :: ${input.subject} (dev mailbox)`);
    return { delivered: false, queued: true };
  }

  const result = await deliverWithResend({ to: input.to, subject: input.subject, html: input.html, text: input.text });
  if (result.ok) return { delivered: true, queued: false };

  const now = nowIso();
  const row = await getStore()
    .collection<OutboxMessage>("outbox")
    .insert({
      id: crypto.randomUUID(),
      channel: "email",
      to: input.to,
      subject: input.subject,
      body: input.html,
      kind: input.kind,
      status: "failed",
      attempts: 1,
      lastAttemptAt: now,
      error: result.error ?? "unknown",
      provider: "resend",
      sentAt: null,
      meta: input.meta,
      createdAt: now,
      updatedAt: now,
    });
  console.error(`[paceup:mail] Queued failed ${input.kind} email ${row.id} for retry`);
  return { delivered: false, queued: true };
}

/**
 * Send queued email from the outbox. The admin console calls this; it is
 * idempotent enough to retry safely because statuses are checked per row.
 */
export async function flushOutbox(options: { limit?: number; includeFailed?: boolean } = {}): Promise<{
  configured: boolean;
  sent: number;
  failed: number;
  skipped: number;
}> {
  if (!process.env.RESEND_API_KEY) return { configured: false, sent: 0, failed: 0, skipped: 0 };
  const db = getStore();
  const rows = await db.collection<OutboxMessage>("outbox").find({
    where: { channel: "email" },
    orderBy: { field: "createdAt", direction: "asc" },
  });
  const staleBefore = Date.now() - 15 * 60 * 1000;
  const candidates = rows
    .filter(
      (row) =>
        row.status === undefined ||
        row.status === "queued" ||
        (options.includeFailed && row.status === "failed") ||
        // A crash mid-send must not leave a row stuck in "sending" forever.
        (row.status === "sending" && row.lastAttemptAt != null && new Date(row.lastAttemptAt).getTime() < staleBefore)
    )
    .filter((row) => (row.attempts ?? 0) < 5)
    .slice(0, options.limit ?? 20);
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const row of candidates) {
    await db.collection<OutboxMessage>("outbox").update(row.id, { status: "sending", updatedAt: nowIso() });
    const result = await deliverWithResend({
      to: row.to,
      subject: row.subject ?? "PaceUp",
      html: row.body,
    });
    const now = nowIso();
    if (result.ok) {
      sent++;
      await db.collection<OutboxMessage>("outbox").update(row.id, {
        status: "sent",
        sentAt: now,
        error: null,
        provider: "resend",
        attempts: (row.attempts ?? 0) + 1,
        lastAttemptAt: now,
        updatedAt: now,
      });
    } else {
      const attempts = (row.attempts ?? 0) + 1;
      if (attempts >= 5) skipped++;
      failed++;
      await db.collection<OutboxMessage>("outbox").update(row.id, {
        status: "failed",
        error: result.error ?? "unknown",
        provider: "resend",
        attempts,
        lastAttemptAt: now,
        updatedAt: now,
      });
    }
  }
  return { configured: true, sent, failed, skipped };
}

export interface OutboxRow extends OutboxMessage {
  status: NonNullable<OutboxMessage["status"]>;
}

export async function listOutbox(options: { status?: string; limit?: number } = {}): Promise<OutboxRow[]> {
  const rows = await getStore()
    .collection<OutboxMessage>("outbox")
    .find({ orderBy: { field: "createdAt", direction: "desc" }, limit: 300 });
  return rows
    .map((row) => ({ ...row, status: row.status ?? ("queued" as const) }))
    .filter((row) => !options.status || options.status === "all" || row.status === options.status)
    .slice(0, options.limit ?? 100);
}

export async function outboxSummary(): Promise<Record<"queued" | "sending" | "sent" | "failed", number> & { total: number }> {
  const rows = await getStore().collection<OutboxMessage>("outbox").find();
  const summary = { queued: 0, sending: 0, sent: 0, failed: 0, total: rows.length };
  for (const row of rows) {
    const status = row.status ?? "queued";
    summary[status] += 1;
  }
  return summary;
}

export async function sendSms(to: string, body: string, kind: EmailKind = "otp"): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;

  if (!sid || !token || !from) {
    await storeOutbox({ channel: "sms", to, body, kind });
    console.info(`[paceup:sms] → ${to}: ${body}`);
    return;
  }

  try {
    const params = new URLSearchParams({ To: to, From: from, Body: body });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error(`[paceup:sms] Twilio error ${res.status}: ${(await res.text()).slice(0, 300)}`);
      await storeOutbox({ channel: "sms", to, body, kind, meta: { deliveryError: `twilio_${res.status}` } });
    }
  } catch (err) {
    console.error("[paceup:sms] Delivery failed:", err);
    await storeOutbox({ channel: "sms", to, body, kind, meta: { deliveryError: "network" } });
  }
}

export function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f6fb;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#0f172a">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fb;padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden">
        <tr><td style="padding:20px 28px;border-bottom:1px solid #eef2f7">
          <img src="${appUrl("/brand/paceup-icon-64.png")}" width="28" height="28" alt="PaceUp" style="vertical-align:middle;border-radius:6px" />
          <span style="font-size:18px;font-weight:700;margin-left:10px;vertical-align:middle">PaceUp</span>
        </td></tr>
        <tr><td style="padding:28px">
          <h1 style="font-size:20px;margin:0 0 14px">${escapeHtml(title)}</h1>
          <div style="font-size:14px;line-height:1.65;color:#334155">${bodyHtml}</div>
        </td></tr>
        <tr><td style="padding:18px 28px;border-top:1px solid #eef2f7;font-size:12px;color:#94a3b8">
          PaceUp — Plan Smart. Move Forward.
        </td></tr>
      </table>
    </td></tr>
  </table></body></html>`;
}

export function button(href: string, label: string): string {
  return `<p style="margin:22px 0"><a href="${href}" style="display:inline-block;background:#0033FF;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:4px;font-weight:600">${escapeHtml(label)}</a></p>`;
}

export async function sendVerificationEmail(email: string, token: string): Promise<void> {
  const link = appUrl(`/verify-email?token=${encodeURIComponent(token)}`);
  await sendMail({
    to: email,
    subject: "Verify your PaceUp email",
    kind: "verification",
    html: layout(
      "Verify your email",
      `<p>Welcome to PaceUp. Confirm your email address to secure your account.</p>${button(link, "Verify email")}
       <p style="color:#64748b">If the button does not work, open this link:<br/><span style="word-break:break-all">${escapeHtml(link)}</span></p>
       <p style="color:#64748b">This link expires in 24 hours.</p>`
    ),
    text: `Verify your PaceUp email: ${link}`,
    meta: { token },
  });
}

export async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  const link = appUrl(`/reset-password?token=${encodeURIComponent(token)}`);
  await sendMail({
    to: email,
    subject: "Reset your PaceUp password",
    kind: "password_reset",
    html: layout(
      "Reset your password",
      `<p>We received a request to reset your PaceUp password.</p>${button(link, "Choose a new password")}
       <p style="color:#64748b">If you did not request this, you can ignore this email. This link expires in 1 hour.</p>`
    ),
    text: `Reset your PaceUp password: ${link}`,
    meta: { token },
  });
}

export async function sendReceiptEmail(email: string, subject: string, summary: string): Promise<void> {
  await sendMail({
    to: email,
    subject,
    kind: "receipt",
    html: layout(subject, `<p>${summary}</p><p style="color:#64748b">You can view invoices in Billing.</p>`),
    text: summary,
  });
}

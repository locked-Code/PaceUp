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

async function storeOutbox(message: Omit<OutboxMessage, "id" | "createdAt" | "updatedAt">) {
  const now = nowIso();
  await getStore()
    .collection<OutboxMessage>("outbox")
    .insert({ ...message, id: crypto.randomUUID(), createdAt: now, updatedAt: now });
}

export async function sendMail(input: MailInput): Promise<{ delivered: boolean; queued: boolean }> {
  const from = process.env.MAIL_FROM ?? "PaceUp <no-reply@paceup.app>";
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

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text();
      console.error(`[paceup:mail] Resend error ${res.status}: ${body.slice(0, 300)}`);
      await storeOutbox({
        channel: "email",
        to: input.to,
        subject: input.subject,
        body: input.html,
        kind: input.kind,
        meta: { ...input.meta, deliveryError: `resend_${res.status}` },
      });
      return { delivered: false, queued: true };
    }
    return { delivered: true, queued: false };
  } catch (err) {
    console.error("[paceup:mail] Delivery failed:", err);
    await storeOutbox({
      channel: "email",
      to: input.to,
      subject: input.subject,
      body: input.html,
      kind: input.kind,
      meta: { ...input.meta, deliveryError: "network" },
    });
    return { delivered: false, queued: true };
  }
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

function layout(title: string, bodyHtml: string): string {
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

function button(href: string, label: string): string {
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

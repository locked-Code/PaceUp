import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { sendMail } from "@/lib/mail";
import { notify } from "@/lib/notify";
import { escapeHtml, nowIso } from "@/lib/utils";
import type { SupportTicket, User } from "@/lib/types";
import { logAudit } from "@/server/access";
import { requireSupportReply } from "@/server/admin-access";

export type TicketStatus = SupportTicket["status"];

export async function listSupportTickets(filter: { status?: string; q?: string } = {}): Promise<SupportTicket[]> {
  const rows = await getStore()
    .collection<SupportTicket>("support_tickets")
    .find({ orderBy: { field: "createdAt", direction: "desc" }, limit: 200 });
  const q = filter.q?.trim().toLowerCase();
  return rows.filter((ticket) => {
    if (filter.status && filter.status !== "all" && ticket.status !== filter.status) return false;
    if (q && !`${ticket.subject} ${ticket.email} ${ticket.message}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

export async function replySupportTicket(
  actor: User,
  ticketId: string,
  body: string
): Promise<SupportTicket> {
  await requireSupportReply();
  const text = body.trim();
  if (text.length < 2) throw new AppError("Write a reply first.", { status: 422 });
  if (text.length > 5000) throw new AppError("Replies are limited to 5,000 characters.", { status: 422 });
  const db = getStore();
  const ticket = await db.collection<SupportTicket>("support_tickets").get(ticketId);
  if (!ticket) throw new AppError("Support ticket not found.", { status: 404 });

  const reply = { authorId: actor.id, authorName: actor.name, body: text, at: nowIso() };
  const updated = (await db.collection<SupportTicket>("support_tickets").update(ticketId, {
    replies: [...ticket.replies, reply],
    status: "in_progress",
    updatedAt: nowIso(),
  }))!;

  if (ticket.userId) {
    await notify({
      userId: ticket.userId,
      type: "system",
      title: `Support replied: ${ticket.subject}`,
      body: text.slice(0, 180),
      href: "/app/notifications",
      dedupeKey: `support:${ticket.id}:${ticket.replies.length}`,
    });
  }
  await sendMail({
    to: ticket.email,
    subject: `Re: ${ticket.subject}`,
    kind: "system",
    text,
    html: `<p style="white-space:pre-wrap">${escapeHtml(text)}</p>
<p style="color:#667085">PaceUp support · ticket ${ticket.id}</p>`,
    meta: { ticketId: ticket.id },
  });
  await logAudit({ actor, action: "admin.support.reply", targetType: "support_ticket", targetId: ticket.id });
  return updated;
}

export async function setSupportTicketStatus(
  actor: User,
  ticketId: string,
  status: TicketStatus
): Promise<SupportTicket> {
  await requireSupportReply();
  const updated = (await getStore().collection<SupportTicket>("support_tickets").update(ticketId, {
    status,
    updatedAt: nowIso(),
  }))!;
  if (!updated) throw new AppError("Support ticket not found.", { status: 404 });
  await logAudit({
    actor,
    action: "admin.support.status",
    targetType: "support_ticket",
    targetId: ticketId,
    meta: { status },
  });
  return updated;
}
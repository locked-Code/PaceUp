"use server";

import { z } from "zod";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { getStore } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { sendMail } from "@/lib/mail";
import { escapeHtml, nowIso } from "@/lib/utils";
import { clientIp, getCurrentUser } from "@/lib/auth/session";
import type { SupportTicket } from "@/lib/types";
import { ok, fail, type ActionResult } from "@/lib/errors";
import { parseWithFields, runAction } from "@/server/action-utils";

const contactSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200),
  subject: z.string().trim().min(4, "Add a short subject.").max(160),
  category: z.enum(["general", "billing", "storage", "technical", "privacy", "security"]).default("general"),
  message: z.string().trim().min(20, "Please include at least 20 characters so we can help.").max(5000),
});

export type ContactInput = z.input<typeof contactSchema>;

export async function submitContactAction(input: ContactInput): Promise<ActionResult> {
  return runAction(async () => {
    const data = parseWithFields(contactSchema, input);

    const ip = await clientIp();
    const limit = checkRateLimit(`contact:${ip}`, 5, 60 * 60 * 1000);
    if (!limit.ok) {
      return fail("Too many messages from this network. Please try again later.");
    }

    const user = await getCurrentUser();
    const now = nowIso();
    const ticket: SupportTicket = {
      id: crypto.randomUUID(),
      userId: user?.id ?? null,
      name: data.name,
      email: data.email,
      subject: `[${data.category}] ${data.subject}`,
      message: data.message,
      status: "open",
      priority: data.category === "security" || data.category === "billing" ? "high" : "normal",
      replies: [],
      createdAt: now,
      updatedAt: now,
    };
    await getStore().collection<SupportTicket>("support_tickets").insert(ticket);

    await sendMail({
      to: SUPPORT_EMAIL,
      subject: `${ticket.subject} — ${data.name}`,
      kind: "system",
      text: `${data.name} <${data.email}>\n\n${data.message}`,
      html: `<p><strong>${escapeHtml(data.name)}</strong> &lt;${escapeHtml(data.email)}&gt;</p>
<p>Category: ${escapeHtml(data.category)}</p>
<p style="white-space:pre-wrap">${escapeHtml(data.message)}</p>
<p style="color:#667085">Ticket ${ticket.id} · ${now}</p>`,
      meta: { ticketId: ticket.id, category: data.category },
    });

    return ok(
      undefined,
      "Your message is in. We reply from support@paceup.app — check spam if you don't see a response."
    );
  });
}

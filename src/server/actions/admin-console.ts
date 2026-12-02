"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { parse, runAction } from "@/server/action-utils";
import type { AdminGrant, SiteContent, SupportTicket } from "@/lib/types";
import {
  inviteAssistant,
  redeemAssistantCode,
  revokeAssistant,
  updateAssistantGrant,
} from "@/server/services/assistants";
import { publishSiteContent, revertSiteContent, saveSiteContentDraft } from "@/server/services/cms";
import { replySupportTicket, setSupportTicketStatus, type TicketStatus } from "@/server/services/support";

const assistantInput = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(200),
  pages: z
    .array(z.object({ page: z.string().min(1).max(40), mode: z.enum(["view", "manage"]) }))
    .max(20)
    .default([]),
  readOnly: z.boolean().default(false),
});

export async function inviteAssistantAction(
  input: unknown
): Promise<ActionResult<{ grant: AdminGrant; code?: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(assistantInput, input);
    const result = await inviteAssistant(user, data);
    revalidatePath("/app/admin/assistants");
    return ok(
      result,
      result.code
        ? `Invitation created. Share code ${result.code} — it expires in 14 days.`
        : "Assistant activated and notified."
    );
  });
}

export async function updateAssistantGrantAction(
  grantId: string,
  input: unknown
): Promise<ActionResult<{ grant: AdminGrant }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(assistantInput.omit({ email: true }), input);
    const grant = await updateAssistantGrant(user, grantId, data);
    revalidatePath("/app/admin/assistants");
    return ok({ grant }, "Permissions updated.");
  });
}

export async function revokeAssistantAction(grantId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await revokeAssistant(user, grantId);
    revalidatePath("/app/admin/assistants");
    return ok(undefined, "Assistant access revoked.");
  });
}

export async function redeemAssistantCodeAction(code: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await redeemAssistantCode(user, code);
    revalidatePath("/app/admin");
    return ok(undefined, "Assistant access activated. Open the admin area.");
  });
}

export async function saveSiteContentDraftAction(id: string, value: string): Promise<ActionResult<{ entry: SiteContent }>> {
  return runAction(async () => {
    const user = await requireUser();
    const entry = await saveSiteContentDraft(user, id, value);
    revalidatePath("/app/admin/cms");
    return ok({ entry }, "Draft saved. Publish to make it live.");
  });
}

export async function publishSiteContentAction(id: string): Promise<ActionResult<{ entry: SiteContent }>> {
  return runAction(async () => {
    const user = await requireUser();
    const entry = await publishSiteContent(user, id);
    revalidatePath("/app/admin/cms");
    revalidatePath("/", "layout");
    return ok({ entry }, "Published.");
  });
}

export async function revertSiteContentAction(id: string): Promise<ActionResult<{ entry: SiteContent }>> {
  return runAction(async () => {
    const user = await requireUser();
    const entry = await revertSiteContent(user, id);
    revalidatePath("/app/admin/cms");
    return ok({ entry }, "Draft discarded.");
  });
}

export async function replySupportTicketAction(
  ticketId: string,
  body: string
): Promise<ActionResult<{ ticket: SupportTicket }>> {
  return runAction(async () => {
    const user = await requireUser();
    const ticket = await replySupportTicket(user, ticketId, body);
    revalidatePath("/app/admin/support");
    return ok({ ticket }, "Reply sent.");
  });
}

export async function setSupportTicketStatusAction(
  ticketId: string,
  status: TicketStatus
): Promise<ActionResult<{ ticket: SupportTicket }>> {
  return runAction(async () => {
    const user = await requireUser();
    const ticket = await setSupportTicketStatus(user, ticketId, status);
    revalidatePath("/app/admin/support");
    return ok({ ticket }, `Ticket marked ${status.replace("_", " ")}.`);
  });
}
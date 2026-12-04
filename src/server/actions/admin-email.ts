"use server";

import { revalidatePath } from "next/cache";
import { ok, type ActionResult } from "@/lib/errors";
import { runAction } from "@/server/action-utils";
import { requireAdminPageAction } from "@/server/admin-access";
import { flushOutbox } from "@/lib/mail";

export async function flushOutboxAction(includeFailed = false): Promise<ActionResult<{ sent: number; failed: number }>> {
  return runAction(async () => {
    await requireAdminPageAction("email", "manage");
    const result = await flushOutbox({ includeFailed, limit: 20 });
    revalidatePath("/app/admin/email");
    if (!result.configured) {
      return { ok: false, error: "RESEND_API_KEY is not configured on this server. Emails stay queued until it is set." };
    }
    return ok(
      { sent: result.sent, failed: result.failed },
      `${result.sent} sent, ${result.failed} failed${result.skipped ? `, ${result.skipped} reached the retry cap` : ""}.`
    );
  });
}

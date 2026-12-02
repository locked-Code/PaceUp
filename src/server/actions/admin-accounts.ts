"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { ok, type ActionResult } from "@/lib/errors";
import { runAction } from "@/server/action-utils";
import { createAdminAccount, resetAdminPassword } from "@/server/services/admin-accounts";

const createSchema = z.object({
  name: z.string().trim().min(2, "Enter the admin's name.").max(80),
  email: z.string().trim().email("Enter a valid email address.").max(254),
  password: z.string().min(1, "Enter a password."),
});

export async function createAdminAccountAction(input: unknown): Promise<ActionResult<{ email: string }>> {
  return runAction(async () => {
    const admin = await requireAdmin();
    const data = createSchema.parse(input);
    const created = await createAdminAccount(admin, data);
    revalidatePath("/app/admin/users");
    return ok({ email: created.email }, `${created.name} can now sign in as a super admin.`);
  });
}

const resetSchema = z.object({
  userId: z.string().min(1),
  password: z.string().min(1, "Enter a new password."),
});

export async function resetAdminPasswordAction(input: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const admin = await requireAdmin();
    const data = resetSchema.parse(input);
    const updated = await resetAdminPassword(admin, data.userId, data.password);
    revalidatePath("/app/admin/users");
    return ok(undefined, `Password updated for ${updated.email}. Other sessions were signed out.`);
  });
}

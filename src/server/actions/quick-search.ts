"use server";

import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { getAdminAccess } from "@/server/admin-access";
import { runAction } from "@/server/action-utils";
import { quickSearch, type QuickSearchResult } from "@/server/services/quick-search";

export async function quickSearchAction(query: string): Promise<ActionResult<QuickSearchResult>> {
  return runAction(async () => {
    const user = await requireUser();
    const access = await getAdminAccess(user);
    return ok(await quickSearch(user, access.superAdmin || Boolean(access.grant), String(query ?? "")));
  });
}

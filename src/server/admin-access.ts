import { redirect } from "next/navigation";
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { adminPageMeta, ADMIN_PAGE_KEYS, resolvePageAccess, type AdminPageAccess, type AdminPageKey, type AdminPageMode } from "@/lib/admin-pages";
import type { AdminGrant, User } from "@/lib/types";

export interface AdminAccess {
  superAdmin: boolean;
  grant: AdminGrant | null;
  pages: AdminPageAccess;
  /** Legacy view: super admins get "*" so the CMS editor unlocks every section. */
  contentPages: string[];
  canMonitor: boolean;
  canReplySupport: boolean;
}

export async function getAdminAccess(user: User): Promise<AdminAccess> {
  if (user.role === "admin") {
    return {
      superAdmin: true,
      grant: null,
      pages: resolvePageAccess(null),
      contentPages: ["*"],
      canMonitor: true,
      canReplySupport: true,
    };
  }
  const rows = await getStore()
    .collection<AdminGrant>("admin_grants")
    .find({ where: { userId: user.id, status: "active" }, limit: 1 });
  const grant = rows[0] ?? null;
  const pages = resolvePageAccess(grant);
  return {
    superAdmin: false,
    grant,
    pages,
    contentPages: pages.cms ? ["*"] : [],
    canMonitor: Boolean(pages.overview || pages.users || pages.audit),
    canReplySupport: pages.support === "manage" || pages.feedback === "manage",
  };
}

/** Effective mode: super admins manage everything, read-only grants are capped at view. */
export function pageMode(access: AdminAccess, page: AdminPageKey): AdminPageMode | null {
  if (access.superAdmin) return "manage";
  const mode = access.pages[page];
  if (!mode) return null;
  if (mode === "manage" && access.grant?.readOnly) return "view";
  return mode;
}

export function canViewPage(access: AdminAccess, page: AdminPageKey): boolean {
  return pageMode(access, page) !== null;
}

export function canManagePage(access: AdminAccess, page: AdminPageKey): boolean {
  return pageMode(access, page) === "manage";
}

/** First page the account may open, used when a page guard needs to bounce them. */
export function adminHome(access: AdminAccess): string {
  for (const key of ADMIN_PAGE_KEYS) {
    const meta = adminPageMeta(key);
    if (meta && access.pages[key]) return meta.href;
  }
  return "/app";
}

export function canEditPage(access: AdminAccess, _page: string): boolean {
  if (access.superAdmin) return true;
  return canManagePage(access, "cms");
}

export async function requireAdminArea(): Promise<{ user: User; access: AdminAccess }> {
  const user = await requireUser();
  const access = await getAdminAccess(user);
  if (!access.superAdmin && !access.grant) redirect("/app");
  return { user, access };
}

export async function requireSuperAdminPage(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/app");
  return user;
}

export async function requireAdminPage(
  page: AdminPageKey,
  mode: AdminPageMode = "view"
): Promise<{ user: User; access: AdminAccess }> {
  const { user, access } = await requireAdminArea();
  const effective = pageMode(access, page);
  if (!effective) redirect(adminHome(access));
  if (mode === "manage" && effective !== "manage") redirect(adminHome(access));
  return { user, access };
}

export async function requireAdminPageAction(
  page: AdminPageKey,
  mode: AdminPageMode = "manage"
): Promise<{ user: User; access: AdminAccess }> {
  const user = await requireUser();
  const access = await getAdminAccess(user);
  const effective = pageMode(access, page);
  if (!effective) throw new AppError("Your assistant permissions do not include this page.", { status: 403 });
  if (mode === "manage" && effective !== "manage") {
    throw new AppError("You have view-only access to this page.", { status: 403, code: "admin_view_only" });
  }
  return { user, access };
}

export async function hasAdminPage(user: User, page: AdminPageKey, mode: AdminPageMode = "view"): Promise<boolean> {
  const access = await getAdminAccess(user);
  const effective = pageMode(access, page);
  if (!effective) return false;
  return mode === "view" ? true : effective === "manage";
}

export async function requireMonitor(): Promise<{ user: User; access: AdminAccess }> {
  return requireAdminPage("overview");
}

export async function requireSupportReply(): Promise<{ user: User; access: AdminAccess }> {
  return requireAdminPageAction("support", "manage");
}

export async function requireSuperAdminAction(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "admin") {
    throw new AppError("Only the super admin can change business controls.", { status: 403 });
  }
  return user;
}

export async function requireContentEdit(_page: string): Promise<{ user: User; access: AdminAccess }> {
  return requireAdminPageAction("cms", "manage");
}

export async function requireMonitorAction(): Promise<{ user: User; access: AdminAccess }> {
  return requireAdminPageAction("overview", "view");
}

import type { AdminGrant } from "@/lib/types";

export const ADMIN_PAGES = [
  {
    key: "overview",
    label: "Overview",
    href: "/app/admin",
    blurb: "Counts, sign-ups, storage and revenue",
  },
  {
    key: "map",
    label: "World map",
    href: "/app/admin/map",
    blurb: "Live member geography by country",
  },
  {
    key: "users",
    label: "Users",
    href: "/app/admin/users",
    blurb: "Search members, suspend and restore accounts",
  },
  {
    key: "audit",
    label: "Audit log",
    href: "/app/admin/audit",
    blurb: "Privileged action trail",
  },
  {
    key: "money",
    label: "Money flow",
    href: "/app/admin/money",
    blurb: "Gross, fees, refunds, costs and profit",
  },
  {
    key: "email",
    label: "Email queue",
    href: "/app/admin/email",
    blurb: "Outbox status, failures and retries",
  },
  {
    key: "health",
    label: "System health",
    href: "/app/admin/health",
    blurb: "Integrations, volumes, limits and scale guidance",
  },
  {
    key: "support",
    label: "Support",
    href: "/app/admin/support",
    blurb: "Reply to support tickets",
  },
  {
    key: "feedback",
    label: "Feedback",
    href: "/app/admin/feedback",
    blurb: "Triage ratings and feature requests",
  },
  {
    key: "questionnaires",
    label: "Questionnaires",
    href: "/app/admin/questionnaires",
    blurb: "Ask the platform a question and read results",
  },
  {
    key: "cms",
    label: "Site content",
    href: "/app/admin/cms",
    blurb: "Edit and publish public copy",
  },
  {
    key: "pricing",
    label: "Pricing & margin",
    href: "/app/admin/pricing",
    blurb: "Plans, storage packages and cost model",
  },
  {
    key: "settings",
    label: "Business controls",
    href: "/app/admin/settings",
    blurb: "Limits, guardrails and cost assumptions",
  },
  {
    key: "assistants",
    label: "Assistants",
    href: "/app/admin/assistants",
    blurb: "Invite and revoke assistant admins",
    superOnly: true,
  },
] as const;

export type AdminPageKey = (typeof ADMIN_PAGES)[number]["key"];
export type AdminPageMode = "view" | "manage";
export type AdminPageAccess = Partial<Record<AdminPageKey, AdminPageMode>>;

export const ADMIN_PAGE_KEYS = ADMIN_PAGES.map((page) => page.key) as AdminPageKey[];
export const GRANTABLE_ADMIN_PAGES = ADMIN_PAGES.filter((page) => !("superOnly" in page && page.superOnly));

const LEGACY_CONTENT_SECTIONS = ["landing", "about", "pricing", "faq", "footer"];

/**
 * Normalises both the new per-page grant shape and the legacy
 * contentPages/canMonitor/canReplySupport flags into one access map.
 */
export function resolvePageAccess(
  grant: Pick<AdminGrant, "pages" | "contentPages" | "canMonitor" | "canReplySupport"> | null
): AdminPageAccess {
  const access: AdminPageAccess = {};
  if (!grant) return access;

  if (grant.pages?.length) {
    for (const row of grant.pages) {
      if (!ADMIN_PAGE_KEYS.includes(row.page as AdminPageKey)) continue;
      if (row.page === "assistants") continue;
      const page = row.page as AdminPageKey;
      if (access[page] !== "manage") access[page] = row.mode === "manage" ? "manage" : "view";
    }
    return access;
  }

  if ((grant.contentPages ?? []).some((section) => LEGACY_CONTENT_SECTIONS.includes(section))) {
    access.cms = "manage";
  }
  if (grant.canMonitor) {
    access.overview = "view";
    access.users = "view";
    access.audit = "view";
  }
  if (grant.canReplySupport) {
    access.support = "manage";
    access.feedback = "manage";
  }
  return access;
}

export function adminPageMeta(key: AdminPageKey) {
  return ADMIN_PAGES.find((page) => page.key === key);
}

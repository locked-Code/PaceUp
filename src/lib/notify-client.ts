import { toast } from "sonner";

export interface NoticeCta {
  label: string;
  href?: string;
  onClick?: () => void;
}

function sonnerAction(cta?: NoticeCta) {
  if (!cta) return undefined;
  return {
    label: cta.label,
    onClick:
      cta.onClick ??
      (() => {
        if (cta.href) window.location.assign(cta.href);
      }),
  };
}

export function notifySuccess(title: string, options?: { description?: string; cta?: NoticeCta }) {
  toast.success(title, { description: options?.description, action: sonnerAction(options?.cta) });
}

export function notifyError(title: string, options?: { description?: string; cta?: NoticeCta }) {
  toast.error(title, { description: options?.description, action: sonnerAction(options?.cta) });
}

export const UPGRADE_CTA: NoticeCta = { label: "View plans", href: "/app/billing" };

const BILLING_ERROR_CODES = new Set([
  "project_limit",
  "member_limit",
  "task_limit",
  "premium_required",
  "trial_ended",
  "ai_quota",
  "storage_full",
  "storage_unavailable_on_plan",
  "storage_unavailable",
]);

export function ctaForCode(code?: string): NoticeCta | undefined {
  return code && BILLING_ERROR_CODES.has(code) ? UPGRADE_CTA : undefined;
}

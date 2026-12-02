export const REMOVAL_REASONS = [
  { id: "dismissal", label: "Dismissal" },
  { id: "suspension", label: "Temporary suspension" },
  { id: "contract_ended", label: "Contract or engagement ended" },
  { id: "role_change", label: "Role or team change" },
  { id: "work_complete", label: "Project or phase completed" },
  { id: "performance", label: "Performance concerns" },
  { id: "policy", label: "Policy or conduct violation" },
  { id: "inactivity", label: "Inactivity" },
  { id: "redundancy", label: "Redundancy" },
  { id: "member_request", label: "Member requested to leave" },
  { id: "other", label: "Other" },
] as const;

export type RemovalReasonId = (typeof REMOVAL_REASONS)[number]["id"];

const LABELS = new Map(REMOVAL_REASONS.map((reason) => [reason.id, reason.label]));

export function removalReasonLabels(ids: string[]): string[] {
  return Array.from(new Set(ids))
    .filter((id) => LABELS.has(id as RemovalReasonId))
    .map((id) => LABELS.get(id as RemovalReasonId) ?? "");
}

export function removalSummary(labels: string[], note: string): string {
  return `${labels.join(", ")} — ${note}`.slice(0, 1200);
}
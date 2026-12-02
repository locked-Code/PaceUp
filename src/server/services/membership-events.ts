import { getStore } from "@/lib/db";
import { notify } from "@/lib/notify";
import { nowIso } from "@/lib/utils";
import type { MembershipEvent, User } from "@/lib/types";

export async function recordMembershipEvent(
  actor: User,
  input: {
    scope: MembershipEvent["scope"];
    action: MembershipEvent["action"];
    subjectUserId: string;
    scopeName: string;
    reasons: string[];
    note: string;
    projectId?: string | null;
    teamId?: string | null;
    orgId?: string | null;
    role?: string | null;
    notifySubject?: boolean;
  }
): Promise<MembershipEvent> {
  const now = nowIso();
  const event: MembershipEvent = {
    id: crypto.randomUUID(),
    scope: input.scope,
    action: input.action,
    actorId: actor.id,
    subjectUserId: input.subjectUserId,
    projectId: input.projectId ?? null,
    teamId: input.teamId ?? null,
    orgId: input.orgId ?? null,
    scopeName: input.scopeName.slice(0, 160),
    role: input.role ?? null,
    reasons: input.reasons,
    note: input.note.slice(0, 1000),
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<MembershipEvent>("membership_events").insert(event);
  if (input.notifySubject !== false) {
    await notify({
    userId: input.subjectUserId,
    type: "member_changed",
    title:
      input.action === "suspend"
        ? `Access suspended in ${input.scopeName}`
        : `Access ended in ${input.scopeName}`,
    body: `${actor.name} recorded: ${input.reasons.join(", ")}. ${input.note}`.slice(0, 500),
    href: "/app/portfolio",
    });
  }
  return event;
}

export async function privacyDeparturesFor(userId: string): Promise<MembershipEvent[]> {
  return getStore()
    .collection<MembershipEvent>("membership_events")
    .find({ where: { subjectUserId: userId }, orderBy: { field: "createdAt", direction: "desc" }, limit: 30 });
}
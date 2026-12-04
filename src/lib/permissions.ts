import type { MembershipStatus, ProjectMember, ProjectRole } from "@/lib/types";

export type Capability =
  | "project.view"
  | "project.edit"
  | "project.activate"
  | "project.delete"
  | "project.report"
  | "members.view"
  | "members.manage"
  | "members.invite"
  | "roles.manage"
  | "structure.manage"
  | "task.create"
  | "task.edit"
  | "task.assign"
  | "task.review"
  | "task.delete"
  | "chat.post"
  | "resource.upload"
  | "poll.manage"
  | "poll.vote"
  | "recommendation.create"
  | "notebook.edit";

const ALL: Capability[] = [
  "project.view",
  "project.edit",
  "project.activate",
  "project.delete",
  "project.report",
  "members.view",
  "members.manage",
  "members.invite",
  "roles.manage",
  "structure.manage",
  "task.create",
  "task.edit",
  "task.assign",
  "task.review",
  "task.delete",
  "chat.post",
  "resource.upload",
  "poll.manage",
  "poll.vote",
  "recommendation.create",
  "notebook.edit",
];

const ROLE_CAPABILITIES: Record<ProjectRole, Capability[]> = {
  owner: ALL,
  manager: ALL.filter((c) => c !== "project.delete"),
  lead: [
    "project.view",
    "project.edit",
    "project.report",
    "members.view",
    "structure.manage",
    "task.create",
    "task.edit",
    "task.assign",
    "task.review",
    "chat.post",
    "resource.upload",
    "poll.manage",
    "poll.vote",
    "recommendation.create",
    "notebook.edit",
  ],
  reviewer: [
    "project.view",
    "project.report",
    "members.view",
    "task.review",
    "task.edit",
    "chat.post",
    "resource.upload",
    "poll.vote",
    "recommendation.create",
    "notebook.edit",
  ],
  contributor: [
    "project.view",
    "members.view",
    "task.edit",
    "chat.post",
    "resource.upload",
    "poll.vote",
    "recommendation.create",
    "notebook.edit",
  ],
  viewer: ["project.view", "members.view", "poll.vote"],
};

export function capabilitiesFor(role: ProjectRole, status: MembershipStatus = "active"): Set<Capability> {
  if (status !== "active") return new Set();
  return new Set(ROLE_CAPABILITIES[role] ?? []);
}

export function can(role: ProjectRole | null, status: MembershipStatus | null, capability: Capability): boolean {
  if (!role || status !== "active") return false;
  return (ROLE_CAPABILITIES[role] ?? []).includes(capability);
}

/** Base role capabilities plus any valid, time-bound assistant delegation. */
export function capabilitiesForMember(
  member: Pick<ProjectMember, "role" | "status" | "assistantForId" | "assistantCapabilities" | "assistantExpiresAt">
): Set<Capability> {
  const caps = capabilitiesFor(member.role, member.status);
  if (!member.assistantForId || !member.assistantExpiresAt) return caps;
  if (new Date(member.assistantExpiresAt).getTime() <= Date.now()) return caps;
  for (const capability of member.assistantCapabilities ?? []) {
    if (ALL.includes(capability as Capability)) caps.add(capability as Capability);
  }
  return caps;
}

export function canMember(
  member: Pick<ProjectMember, "role" | "status" | "assistantForId" | "assistantCapabilities" | "assistantExpiresAt">,
  capability: Capability
): boolean {
  return capabilitiesForMember(member).has(capability);
}

export function isManagerLike(role: ProjectRole | null): boolean {
  return role === "owner" || role === "manager";
}

export function assignableRoles(actorRole: ProjectRole): ProjectRole[] {
  if (actorRole === "owner") return ["manager", "lead", "reviewer", "contributor", "viewer"];
  if (actorRole === "manager") return ["lead", "reviewer", "contributor", "viewer"];
  return [];
}

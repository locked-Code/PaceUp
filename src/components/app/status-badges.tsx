import { Badge } from "@/components/ui/badge";
import { PRIORITY_META, PROJECT_ROLE_META, PROJECT_STATUS_META, TASK_STATUS_META, WORK_STATUSES } from "@/lib/constants";
import type { ProjectPriority, ProjectRole, ProjectStatus, TaskStatus, WorkStatus } from "@/lib/types";
import { titleCase } from "@/lib/utils";

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const meta = PROJECT_STATUS_META[status];
  return <span className={`badge-status ${meta.tone}`}>{meta.label}</span>;
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const meta = TASK_STATUS_META[status];
  return <span className={`badge-status ${meta.tone}`}>{meta.label}</span>;
}

export function PriorityBadge({ priority }: { priority: ProjectPriority }) {
  const meta = PRIORITY_META[priority];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${meta.tone}`}>
      <span className={`size-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: ProjectRole }) {
  const variant = role === "owner" ? "default" : role === "manager" || role === "lead" ? "info" : "muted";
  return <Badge variant={variant}>{PROJECT_ROLE_META[role].label}</Badge>;
}

export function WorkStatusBadge({ status }: { status: WorkStatus | string }) {
  const valid = (WORK_STATUSES as readonly string[]).includes(status);
  const variant =
    status === "completed" ? "success" : status === "in_progress" ? "default" : status === "on_hold" ? "warning" : status === "cancelled" ? "destructive" : "muted";
  return <Badge variant={variant}>{valid ? titleCase(status) : titleCase(status)}</Badge>;
}

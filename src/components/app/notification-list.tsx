"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlarmClock,
  BadgeDollarSign,
  Bell,
  CheckCheck,
  CheckCircle2,
  HardDrive,
  Mail,
  MessageSquare,
  Sparkles,
  UserPlus,
  Vote,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Notification } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { markAllNotificationsReadAction, dismissNotificationAction } from "@/server/actions/auth";
import { markNotificationReadAction } from "@/server/actions/notifications";
import { cn, formatDateTime, timeAgo } from "@/lib/utils";

const TYPE_LABEL: Record<string, string> = {
  invitation: "Invitation",
  invitation_response: "Invitation",
  task_assigned: "Task",
  task_submitted: "Review",
  task_reviewed: "Review",
  member_changed: "Members",
  message: "Chat",
  billing: "Billing",
  storage: "Storage",
  ai: "AI",
  portfolio_access: "Portfolio",
  system: "System",
  mention: "Mention",
  poll: "Poll",
  deadline: "Deadline",
};

function iconFor(type: string) {
  switch (type) {
    case "invitation":
    case "invitation_response":
    case "member_changed":
      return UserPlus;
    case "task_assigned":
      return CheckCircle2;
    case "task_submitted":
    case "task_reviewed":
      return CheckCheck;
    case "message":
    case "mention":
      return MessageSquare;
    case "billing":
      return BadgeDollarSign;
    case "storage":
      return HardDrive;
    case "ai":
      return Sparkles;
    case "poll":
      return Vote;
    case "deadline":
      return AlarmClock;
    default:
      return type === "system" ? Bell : Mail;
  }
}

function actionLabel(type: string): string {
  if (type === "task_submitted" || type === "task_reviewed") return "Review";
  if (type === "deadline") return "View deadline";
  if (type === "billing") return "Open billing";
  if (type === "storage") return "Manage storage";
  if (type === "invitation") return "View invitation";
  if (type === "message" || type === "mention") return "Open chat";
  return "Open";
}

export function NotificationList({ notifications }: { notifications: Notification[] }) {
  const router = useRouter();
  const [pending, setPending] = React.useState<string | null>(null);
  const unread = notifications.filter((n) => !n.readAt).length;

  async function markAll() {
    setPending("all");
    const result = await markAllNotificationsReadAction();
    setPending(null);
    if (result.ok) {
      toast.success("All notifications marked as read.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function dismiss(id: string) {
    setPending(id);
    const result = await dismissNotificationAction(id);
    setPending(null);
    if (result.ok) {
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function onOpen(id: string, readAt: string | null | undefined) {
    if (!readAt) await markNotificationReadAction(id);
  }

  if (!notifications.length) {
    return (
      <EmptyState
        title="You're all caught up"
        description="Invitations, task reviews, mentions, deadlines and billing updates will appear here."
      />
    );
  }

  return (
    <div className="space-y-3">
      {unread > 0 && (
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={markAll} loading={pending === "all"}>
            <CheckCheck /> Mark all read ({unread})
          </Button>
        </div>
      )}
      <ul className="space-y-2">
        {notifications.map((n) => {
          const Icon = iconFor(n.type);
          return (
            <li
              key={n.id}
              className={cn(
                "relative flex gap-3 rounded-lg border bg-card p-3.5 shadow-sm",
                n.readAt ? "border-border" : "border-primary/30 bg-primary/[0.03]"
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md",
                  n.readAt ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"
                )}
              >
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[13px] font-semibold leading-snug">{n.title}</p>
                  <Badge variant="muted">{TYPE_LABEL[n.type] ?? "Update"}</Badge>
                  {!n.readAt && <span className="size-1.5 rounded-full bg-primary" aria-label="Unread" />}
                </div>
                {n.body && <p className="text-[12px] leading-5 text-muted-foreground">{n.body}</p>}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {n.href && (
                    <Button asChild size="sm" variant={n.readAt ? "outline" : "default"}>
                      <Link href={n.href} onClick={() => onOpen(n.id, n.readAt)}>
                        {actionLabel(n.type)}
                      </Link>
                    </Button>
                  )}
                  <span className="text-[11px] text-muted-foreground" title={formatDateTime(n.createdAt)}>
                    {timeAgo(n.createdAt)} · {formatDateTime(n.createdAt)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismiss(n.id)}
                disabled={pending === n.id}
                className="h-fit rounded-[3px] p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                aria-label="Dismiss notification"
              >
                <X className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCheck, X } from "lucide-react";
import { toast } from "sonner";
import type { Notification } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { markAllNotificationsReadAction, dismissNotificationAction } from "@/server/actions/auth";
import { markNotificationReadAction } from "@/server/actions/notifications";
import { cn, timeAgo } from "@/lib/utils";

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
};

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
        description="Invitations, task reviews, mentions and billing updates will appear here."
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
      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {notifications.map((n) => (
          <li key={n.id} className={cn("flex items-start gap-3 px-4 py-3", !n.readAt && "bg-primary/[0.035]")}>
            <span
              className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-border" : "bg-primary")}
              aria-label={n.readAt ? "Read" : "Unread"}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[13px] font-medium">{n.title}</p>
                <Badge variant="muted">{TYPE_LABEL[n.type] ?? "Update"}</Badge>
              </div>
              {n.body && <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{n.body}</p>}
              <div className="mt-1 flex items-center gap-3 text-[11px] text-muted-foreground">
                <span>{timeAgo(n.createdAt)}</span>
                {n.href && (
                  <Link
                    href={n.href}
                    onClick={() => onOpen(n.id, n.readAt)}
                    className="font-medium text-primary hover:underline underline-offset-4"
                  >
                    Open
                  </Link>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismiss(n.id)}
              disabled={pending === n.id}
              className="rounded-[3px] p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
              aria-label="Dismiss notification"
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

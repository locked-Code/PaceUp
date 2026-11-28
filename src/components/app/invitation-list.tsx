"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import type { Invitation } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { RoleBadge } from "@/components/app/status-badges";
import { respondInvitationAction } from "@/server/actions/members";
import { formatDate, timeAgo } from "@/lib/utils";

export function InvitationList({
  invitations,
}: {
  invitations: (Invitation & { projectTitle: string; inviterName: string })[];
}) {
  const router = useRouter();
  const [pending, setPending] = React.useState<string | null>(null);

  async function respond(id: string, accept: boolean) {
    setPending(`${id}:${accept ? "yes" : "no"}`);
    const result = await respondInvitationAction(id, accept);
    setPending(null);
    if (result.ok) {
      toast.success(result.message ?? (accept ? "You joined the project." : "Invitation declined."));
      router.refresh();
      if (accept && result.data?.invitation) router.push(`/app/projects/${result.data.invitation.projectId}`);
    } else {
      toast.error(result.error);
      router.refresh();
    }
  }

  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-card">
      {invitations.map((inv) => (
        <li key={inv.id} className="space-y-2 px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/app/projects/${inv.projectId}`} className="text-[13px] font-semibold hover:text-primary">
              {inv.projectTitle}
            </Link>
            <RoleBadge role={inv.role} />
            <span className="ml-auto text-[11px] text-muted-foreground">{timeAgo(inv.createdAt)}</span>
          </div>
          <p className="text-[12px] text-muted-foreground">
            {inv.inviterName} invited you as {inv.role}. Expires {formatDate(inv.expiresAt, "MMM d")}.
          </p>
          {inv.message && (
            <p className="rounded-[4px] border border-border bg-muted/40 px-2.5 py-1.5 text-[12px] italic text-foreground/80">
              “{inv.message}”
            </p>
          )}
          <div className="flex gap-2 pt-0.5">
            <Button
              size="sm"
              onClick={() => respond(inv.id, true)}
              loading={pending === `${inv.id}:yes`}
              disabled={pending !== null}
            >
              Accept & join
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => respond(inv.id, false)}
              loading={pending === `${inv.id}:no`}
              disabled={pending !== null}
            >
              Decline
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { listMyInvitations } from "@/server/services/members";
import { PageHeader, EmptyState } from "@/components/ui/empty-state";
import { InvitationList } from "@/components/app/invitation-list";

export const metadata: Metadata = { title: "Invitations" };

export default async function InvitationsPage() {
  const user = await requireUser();
  const invitations = await listMyInvitations(user);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Project invitations"
        description="PaceUp only lets project managers invite people who already have an account. Accepting adds you to the project with the role shown."
      />
      {invitations.length === 0 ? (
        <EmptyState
          icon={<Mail className="size-5" />}
          title="No pending invitations"
          description="When someone invites you to a project, it will appear here and in your notifications."
        />
      ) : (
        <InvitationList invitations={invitations} />
      )}
    </div>
  );
}

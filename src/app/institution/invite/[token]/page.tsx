import type { Metadata } from "next";
import Link from "next/link";
import { Building2, CalendarClock, Mail, ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { previewInstitutionInvite } from "@/server/services/institutions";
import { AcceptInviteButton } from "@/components/app/institution-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Institution invitation", robots: { index: false, follow: false } };

export default async function InstitutionInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [preview, user] = await Promise.all([previewInstitutionInvite(token), getCurrentUser()]);

  if (!preview) {
    return (
      <div className="mx-auto grid min-h-dvh max-w-lg place-items-center px-4 py-16">
        <div className="w-full rounded-xl border border-border bg-card p-8 text-center">
          <ShieldAlert className="mx-auto size-10 text-muted-foreground" />
          <h1 className="mt-3 text-xl font-semibold">This invitation is not valid</h1>
          <p className="mt-2 text-[13px] text-muted-foreground">It may have been revoked or replaced. Ask your lecturer for a new invitation.</p>
          <Button variant="outline" asChild className="mt-5">
            <Link href="/">Back to PaceUp</Link>
          </Button>
        </div>
      </div>
    );
  }

  const next = `/institution/invite/${token}`;
  const emailMatches = user?.email.toLowerCase() === preview.email.toLowerCase();

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:py-20">
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="h-2 bg-primary" aria-hidden />
        <div className="space-y-5 p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Building2 className="size-6" />
            </span>
            <div>
              <Badge variant="outline">Institution invitation</Badge>
              <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">{preview.org.name}</h1>
              <p className="mt-1 text-[12px] text-muted-foreground">
                Invited as <strong>{preview.kind}</strong>
                {preview.cohortName ? ` · ${preview.cohortName}` : ""}
              </p>
            </div>
          </div>

          <div className="space-y-2 rounded-md border border-border p-3 text-[12px]">
            <p className="flex items-center gap-2">
              <Mail className="size-3.5 text-muted-foreground" /> {preview.email}
            </p>
            <p className="flex items-center gap-2 text-muted-foreground">
              <CalendarClock className="size-3.5" /> Sign in with this exact address to accept. Invitations expire 14 days
              after issue.
            </p>
          </div>

          {preview.expired || preview.accepted ? (
            <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[12px]">
              {preview.accepted ? "This invitation was already accepted." : "This invitation has expired."}
            </p>
          ) : !user ? (
            <div className="space-y-2">
              <Button asChild size="lg">
                <Link href={`/login?next=${encodeURIComponent(next)}`}>Sign in to accept</Link>
              </Button>
              <p className="text-[11px] text-muted-foreground">
                New to PaceUp?{" "}
                <Link href={`/register?next=${encodeURIComponent(next)}`} className="font-medium underline underline-offset-4">
                  Create an account
                </Link>{" "}
                with {preview.email}, then reopen this link.
              </p>
            </div>
          ) : !emailMatches ? (
            <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[12px]">
              You are signed in as {user.email}. This invitation belongs to {preview.email}. Sign out and sign back in
              with the invited address.
            </p>
          ) : (
            <AcceptInviteButton token={token} />
          )}

          <p className="text-[11px] text-muted-foreground">
            Issued for {formatDate(preview.org.createdAt)} · PaceUp institution plan
          </p>
        </div>
      </div>
    </div>
  );
}

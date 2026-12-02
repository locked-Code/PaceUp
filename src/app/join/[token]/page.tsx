import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CalendarRange, Crown, Lock, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { getJoinPreview } from "@/server/services/join";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { JoinButton, JoinSignIn } from "@/components/app/join-button";
import { JoinScanner } from "@/components/app/join-scanner";

export const metadata: Metadata = { title: "Join a project", robots: { index: false, follow: false } };

export default async function JoinProjectPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await getCurrentUser();
  const preview = await getJoinPreview(token, user);

  if (!preview) {
    return (
      <div className="mx-auto grid min-h-dvh max-w-lg place-items-center px-4 py-16">
        <div className="w-full rounded-xl border border-border bg-card p-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-muted">
            <Lock className="size-5 text-muted-foreground" />
          </span>
          <h1 className="mt-4 text-xl font-semibold">This join code is not valid</h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            It may have been rotated by the project owner. Ask them for a fresh QR code.
          </p>
          <Button variant="outline" asChild className="mt-5">
            <Link href="/">Back to PaceUp</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-16">
      <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> PaceUp
      </Link>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="h-2" style={{ backgroundColor: preview.accentColor }} aria-hidden />
        <div className="space-y-5 p-6 sm:p-8">
          <div className="flex items-start gap-4">
            {preview.logoDataUrl ? (
              <img
                src={preview.logoDataUrl}
                alt=""
                width={64}
                height={64}
                className="size-16 shrink-0 rounded-xl border border-border object-cover"
              />
            ) : (
              <div
                className="grid size-16 shrink-0 place-items-center rounded-xl text-lg font-semibold text-white"
                style={{ backgroundColor: preview.accentColor }}
                aria-hidden
              >
                {preview.title.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <Badge variant="outline">You are invited to join</Badge>
              <h1 className="mt-1.5 text-balance text-2xl font-semibold tracking-tight sm:text-3xl">{preview.title}</h1>
              <p className="mt-1 text-[12px] text-muted-foreground">
                Owned by {preview.ownerName} · {preview.memberCount} member{preview.memberCount === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          <div className="grid gap-3 text-[12px] sm:grid-cols-2">
            <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2">
              <Crown className="size-3.5 text-muted-foreground" />
              <span className="text-muted-foreground">Owner</span>
              <span className="ml-auto font-medium">{preview.ownerName}</span>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2">
              <Users className="size-3.5 text-muted-foreground" />
              <span className="text-muted-foreground">Members</span>
              <span className="ml-auto font-medium">{preview.memberCount}</span>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2 sm:col-span-2">
              <CalendarRange className="size-3.5 text-muted-foreground" />
              <span className="text-muted-foreground">Window</span>
              <span className="ml-auto font-medium">
                {formatDate(preview.startDate)} → {formatDate(preview.endDate)}
              </span>
            </div>
          </div>

          <section className="space-y-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Project summary</h2>
            <p className="whitespace-pre-wrap text-[13px] leading-6 text-foreground/90">{preview.description}</p>
            {preview.scope && (
              <p className="rounded-md bg-muted/40 px-3 py-2 text-[12px] leading-5 text-muted-foreground">{preview.scope}</p>
            )}
            {preview.objectives.length > 0 && (
              <ul className="flex flex-wrap gap-1.5 pt-1">
                {preview.objectives.map((objective) => (
                  <li key={objective} className="rounded-[3px] border border-border bg-background px-2 py-1 text-[11px]">
                    {objective}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            {preview.alreadyMember ? (
              <Button asChild size="lg">
                <Link href={`/app/projects/${preview.projectId}`}>Open project</Link>
              </Button>
            ) : preview.joinable ? (
              user ? (
                <JoinButton token={token} />
              ) : (
                <JoinSignIn token={token} />
              )
            ) : (
              <p className="text-[13px] text-muted-foreground">{preview.reason ?? "Joining is unavailable right now."}</p>
            )}
            <JoinScanner label="Scan a different code" />
          </div>
          {!user && (
            <p className="text-[11px] text-muted-foreground">
              New to PaceUp?{" "}
              <Link href="/register" className="font-medium underline underline-offset-4">
                Create an account
              </Link>{" "}
              first, then reopen this join link.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
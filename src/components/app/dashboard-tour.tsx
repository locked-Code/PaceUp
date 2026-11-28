"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Compass, X } from "lucide-react";
import { toast } from "sonner";
import type { ProjectRole } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { completeTutorialAction } from "@/server/actions/auth";

type TourKey = ProjectRole | "member";

interface TourStep {
  title: string;
  body: string;
  href?: string;
  cta?: string;
}

const TOURS: Record<TourKey, { title: string; description: string; steps: TourStep[] }> = {
  owner: {
    title: "Owner tour",
    description: "You own a project. Here is the path from draft to delivered work.",
    steps: [
      {
        title: "Finish your project draft",
        body: "Draft and planned projects stay hidden from work tracking. Complete scope, dates, and structure, then activate explicitly.",
        href: "/app/projects",
        cta: "Open projects",
      },
      {
        title: "Invite your team",
        body: "Invite registered members by email, then assign roles: manager, lead, reviewer, contributor, or viewer.",
        href: "/app/projects",
        cta: "Open a project",
      },
      {
        title: "Plan phases and batches",
        body: "Every task lives in a batch, and every batch in a phase. Build that structure before assigning work.",
        href: "/app/projects",
        cta: "Plan structure",
      },
      {
        title: "Assign and review",
        body: "Tasks move through backlog → ready → in progress → submitted → approved. Reviewers see submissions in their review queue.",
        href: "/app/tasks",
        cta: "Open my tasks",
      },
      {
        title: "Use AI as an assistant",
        body: "AI drafts plans and advice for you to review. It never approves work, rates people, or changes roles on its own.",
        href: "/app/ai",
        cta: "Open AI assistant",
      },
    ],
  },
  manager: {
    title: "Manager tour",
    description: "You can run day-to-day delivery on this project.",
    steps: [
      {
        title: "Your review queue",
        body: "Submitted work appears in My tasks → Waiting on my review. Approve it or request changes with clear feedback.",
        href: "/app/tasks",
        cta: "Open review queue",
      },
      {
        title: "Keep the calendar honest",
        body: "Use the project calendar to spot overlapping work; the server rejects assignments outside the project window.",
        href: "/app/calendar",
        cta: "Open calendar",
      },
      {
        title: "Chat and mentions",
        body: "Project chat supports replies, reactions, edits, and read states. Notifications deep-link back to the thread.",
        href: "/app/messages",
        cta: "Open messages",
      },
    ],
  },
  lead: {
    title: "Lead tour",
    description: "You guide contributors and review submitted work.",
    steps: [
      {
        title: "Structure before tasks",
        body: "Confirm phases and batches so tasks land in the right place before you assign them.",
        href: "/app/projects",
        cta: "Open a project",
      },
      {
        title: "Review with evidence",
        body: "When you request changes, say exactly what is missing — the history stays on the task.",
        href: "/app/tasks",
        cta: "Open my tasks",
      },
      {
        title: "Share knowledge",
        body: "Upload briefs and assets to Files & storage. Storage limits are enforced server-side with warnings at 80/90/100%.",
        href: "/app/storage",
        cta: "Open files",
      },
    ],
  },
  reviewer: {
    title: "Reviewer tour",
    description: "Your job is quality control on submitted work.",
    steps: [
      {
        title: "Review queue first",
        body: "Everything waiting on you is collected under My tasks → Waiting on my review.",
        href: "/app/tasks",
        cta: "Open review queue",
      },
      {
        title: "Request changes, don't rewrite",
        body: "Use Request changes for anything incomplete; approved tasks become locked history.",
      },
      {
        title: "AI can summarise, never decide",
        body: "AI review assist is advisory. The approve or request-changes decision is always yours and is recorded.",
        href: "/app/ai",
        cta: "Open AI assistant",
      },
    ],
  },
  contributor: {
    title: "Contributor tour",
    description: "You execute tasks inside batches.",
    steps: [
      {
        title: "Your assigned work",
        body: "My tasks shows everything assigned to you, sorted by due date, with project and phase context.",
        href: "/app/tasks",
        cta: "Open my tasks",
      },
      {
        title: "Submit when ready",
        body: "Move a task to submitted and your reviewer is notified. Blockers? Mark the task blocked with a reason.",
        href: "/app/tasks",
        cta: "Open my tasks",
      },
      {
        title: "Stay in sync",
        body: "Use project chat for questions; replies, reactions, and read states keep everyone aligned.",
        href: "/app/messages",
        cta: "Open messages",
      },
    ],
  },
  viewer: {
    title: "Viewer tour",
    description: "You have read access to this project.",
    steps: [
      {
        title: "See the whole picture",
        body: "Overview, plan, calendar, tasks, resources, and activity are visible without edit controls.",
        href: "/app/projects",
        cta: "Open projects",
      },
      {
        title: "Follow progress on your dashboard",
        body: "Your dashboard summarises active projects, upcoming due dates, and recent activity.",
        href: "/app",
        cta: "Back to dashboard",
      },
    ],
  },
  member: {
    title: "Getting started",
    description: "You are not in a project yet. Here is the fastest path in.",
    steps: [
      {
        title: "Create or join a project",
        body: "Start a project to become its owner, or accept an invitation from a teammate.",
        href: "/app/projects/new",
        cta: "Create project",
      },
      {
        title: "Complete your profile",
        body: "A complete profile (skills, bio, links) powers your portfolio and helps teammates find you.",
        href: "/app/settings",
        cta: "Open settings",
      },
      {
        title: "Check invitations",
        body: "Invitations to registered users appear in your workspace; accept to gain a project role.",
        href: "/app/invitations",
        cta: "Open invitations",
      },
    ],
  },
};

export function DashboardTour({
  role,
  seen,
}: {
  role: ProjectRole | null;
  seen: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [step, setStep] = React.useState(0);
  const [hidden, setHidden] = React.useState(seen);
  const [busy, setBusy] = React.useState(false);

  const tour = TOURS[(role ?? "member") as TourKey] ?? TOURS.member;
  if (hidden) return null;

  async function finish() {
    setBusy(true);
    const result = await completeTutorialAction({ tutorial: "dashboardTour" });
    setBusy(false);
    setOpen(false);
    setHidden(true);
    if (!result.ok) toast.error(result.error);
    else toast.success("Tour complete. You can replay it from Settings → Appearance.");
  }

  const current = tour.steps[step];
  const last = step === tour.steps.length - 1;

  return (
    <>
      <Card className="border-primary/30 bg-primary/[0.03]">
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Compass className="size-4 text-primary" /> {tour.title}
            </CardTitle>
            <CardDescription>{tour.description}</CardDescription>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Dismiss tour"
            onClick={() => setHidden(true)}
          >
            <X />
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <ul className="grid gap-1.5 text-[13px] text-muted-foreground sm:grid-cols-2">
            {tour.steps.map((item, index) => (
              <li key={item.title} className="flex items-start gap-2">
                <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                  {index + 1}
                </span>
                {item.title}
              </li>
            ))}
          </ul>
          <Button size="sm" onClick={() => setOpen(true)}>
            Start guided tour <ArrowRight className="size-3.5" />
          </Button>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {step + 1} of {tour.steps.length} · {current.title}
            </DialogTitle>
            <DialogDescription>{current.body}</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-1.5">
            {tour.steps.map((item, index) => (
              <span
                key={item.title}
                className={`h-1 flex-1 rounded-full ${index <= step ? "bg-primary" : "bg-muted"}`}
              />
            ))}
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            <div className="flex gap-2">
              {step > 0 && (
                <Button variant="outline" onClick={() => setStep((s) => s - 1)}>
                  Back
                </Button>
              )}
              {current.href && (
                <Button variant="ghost" asChild>
                  <Link href={current.href} onClick={() => setOpen(false)}>
                    {current.cta ?? "Open"}
                  </Link>
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setHidden(true)}>
                Not now
              </Button>
              {last ? (
                <Button onClick={finish} disabled={busy}>
                  {busy ? "Saving…" : "Finish tour"}
                </Button>
              ) : (
                <Button onClick={() => setStep((s) => s + 1)}>Next</Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

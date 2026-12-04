"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, ClipboardCheck, GraduationCap, NotebookPen, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import type { SupervisionWorkspace } from "@/server/services/supervision";
import { InsightPanel } from "@/components/app/insight-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Stat } from "@/components/ui/empty-state";
import { formatDate } from "@/lib/utils";
import {
  acknowledgeSupervisionSessionAction,
  completeSupervisionSessionAction,
  createSupervisionLinkAction,
  endSupervisionLinkAction,
  scheduleSupervisionSessionAction,
} from "@/server/actions/supervision";

export function SupervisionView({ workspace }: { workspace: SupervisionWorkspace }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);

  async function run(key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setBusy(key);
    const res = await fn();
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error ?? "Something went wrong.");
      return false;
    }
    toast.success(res.message ?? "Saved.");
    router.refresh();
    return true;
  }

  if (!workspace.entitled && workspace.supervisors.length === 0) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="space-y-1.5">
          <div className="label-caps">Supervision</div>
          <h1 className="page-title">Support, sessions and notes</h1>
          <p className="page-subtitle">
            The Supervision plan is for academics and consultants who supervise work outside an institution.
            Institutions get supervision included in their plan.
          </p>
        </div>
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex items-start gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
                <GraduationCap className="size-5" />
              </span>
              <div>
                <p className="text-[14px] font-semibold">$39/month · annual = 10 months</p>
                <p className="text-[12px] text-muted-foreground">
                  Up to 10 supervisees, session scheduling, private notes, acknowledgement and project context.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/app/billing">Choose the Supervision plan</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/pricing">Compare plans</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const now = Date.now();
  const upcoming = workspace.sessions.filter((row) => row.status === "scheduled" && new Date(row.scheduledAt).getTime() >= now - 3_600_000);
  const past = workspace.sessions.filter((row) => !upcoming.includes(row));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="label-caps">Supervision</div>
          <h1 className="page-title">Supervision workspace</h1>
          <p className="page-subtitle">Session notes are private to you and the other person. Nothing is generated or auto-applied.</p>
        </div>
        <Badge variant={workspace.scope === "institution" ? "violet" : workspace.scope ? "info" : "muted"}>
          {workspace.scope === "institution" ? "Institution plan" : workspace.scope ? "Standalone plan" : "Supervisee"}
        </Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Supervisees" value={`${workspace.supervisees.length}/${workspace.limit}`} icon={<Users className="size-4" />} />
        <Stat label="Sessions" value={workspace.sessions.length} icon={<CalendarClock className="size-4" />} />
        <Stat label="Upcoming" value={upcoming.length} icon={<NotebookPen className="size-4" />} />
      </div>

      {workspace.isSupervisor && <AddSupervisee workspace={workspace} busy={busy} run={run} />}

      {workspace.isSupervisor && <InsightPanel kind="supervision" title="AI supervision insights (advisory)" />}

      {workspace.supervisees.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Your supervisees ({workspace.supervisees.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {workspace.supervisees.map((person) => (
              <SuperviseeCard key={person.linkId} person={person} busy={busy} run={run} />
            ))}
          </CardContent>
        </Card>
      )}

      {workspace.supervisors.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Your supervisor{workspace.supervisors.length > 1 ? "s" : ""}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {workspace.supervisors.map((person) => (
              <div key={person.linkId} className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border px-3 py-2">
                <div>
                  <p className="text-[12px] font-medium">{person.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {person.email}
                    {person.projectTitles.length ? ` · ${person.projectTitles.join(", ")}` : ""}
                  </p>
                  {person.note && <p className="mt-1 text-[11px] text-muted-foreground">{person.note}</p>}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy === `end-${person.linkId}`}
                  onClick={() => {
                    if (window.confirm(`End supervision with ${person.name}?`)) {
                      void run(`end-${person.linkId}`, () => endSupervisionLinkAction(person.linkId));
                    }
                  }}
                >
                  End
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="size-4" /> Sessions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {workspace.sessions.length === 0 && <p className="text-[12px] text-muted-foreground">No sessions yet.</p>}
          {workspace.sessions.map((session) => {
            const isSupervisor = workspace.supervisees.some((person) => person.linkId === session.linkId);
            return (
              <div key={session.id} className="space-y-2 rounded-[4px] border border-border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[12px] font-semibold">{session.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatDate(session.scheduledAt)} · {session.durationMinutes} min ·{" "}
                      {isSupervisor ? session.superviseeName : session.supervisorName}
                    </p>
                  </div>
                  <StatusBadge status={session.status} />
                </div>
                {session.agenda && <p className="text-[11px] text-muted-foreground">Agenda: {session.agenda}</p>}
                {session.notes && (
                  <p className="whitespace-pre-wrap rounded-[4px] bg-muted/40 px-2.5 py-1.5 text-[12px]">{session.notes}</p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {isSupervisor && session.status === "scheduled" && (
                    <CompleteSession sessionId={session.id} busy={busy} run={run} />
                  )}
                  {!isSupervisor && session.status === "completed" && (
                    <Button
                      size="sm"
                      disabled={busy === `ack-${session.id}`}
                      onClick={() => run(`ack-${session.id}`, () => acknowledgeSupervisionSessionAction(session.id))}
                    >
                      Acknowledge notes
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
          {past.length > 0 && <p className="text-[11px] text-muted-foreground">Older sessions stay in this history.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function StatusBadge({ status }: { status: "scheduled" | "completed" | "acknowledged" }) {
  if (status === "scheduled") return <Badge variant="info">Scheduled</Badge>;
  if (status === "completed") return <Badge variant="warning">Notes ready</Badge>;
  return <Badge variant="success">Acknowledged</Badge>;
}

function AddSupervisee({
  workspace,
  busy,
  run,
}: {
  workspace: SupervisionWorkspace;
  busy: string | null;
  run: (key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => Promise<boolean>;
}) {
  const [email, setEmail] = React.useState("");
  const [note, setNote] = React.useState("");
  const [projectIds, setProjectIds] = React.useState<string[]>([]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserPlus className="size-4" /> Add a supervisee
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sup-email">Their PaceUp email</Label>
            <Input id="sup-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="student@example.com" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sup-note">Short note (optional)</Label>
            <Input id="sup-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Thesis chapter 2" />
          </div>
        </div>
        {workspace.projects.length > 0 && (
          <div className="space-y-1.5">
            <Label>Shared projects (optional)</Label>
            <div className="flex flex-wrap gap-2">
              {workspace.projects.map((project) => (
                <label key={project.id} className="flex items-center gap-1.5 rounded-[4px] border border-border px-2 py-1 text-[11px]">
                  <input
                    type="checkbox"
                    checked={projectIds.includes(project.id)}
                    onChange={(event) =>
                      setProjectIds((current) =>
                        event.target.checked ? [...current, project.id] : current.filter((id) => id !== project.id)
                      )
                    }
                  />
                  {project.title}
                </label>
              ))}
            </div>
          </div>
        )}
        <Button
          loading={busy === "add-link"}
          disabled={!email.trim()}
          onClick={async () => {
            const done = await run("add-link", () =>
              createSupervisionLinkAction({ email, note: note || undefined, projectIds })
            );
            if (done) {
              setEmail("");
              setNote("");
              setProjectIds([]);
            }
          }}
        >
          Add supervisee
        </Button>
        <p className="text-[11px] text-muted-foreground">
          They must already have a PaceUp account. {workspace.scope === "institution" ? "Only students in this institution can be added." : ""}
        </p>
      </CardContent>
    </Card>
  );
}

function SuperviseeCard({
  person,
  busy,
  run,
}: {
  person: SupervisionWorkspace["supervisees"][number];
  busy: string | null;
  run: (key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => Promise<boolean>;
}) {
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [when, setWhen] = React.useState("");
  const [agenda, setAgenda] = React.useState("");

  return (
    <div className="space-y-2 rounded-[4px] border border-border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[12px] font-semibold">{person.name}</p>
          <p className="text-[11px] text-muted-foreground">
            {person.email}
            {person.projectTitles.length ? ` · ${person.projectTitles.join(", ")}` : ""}
          </p>
          {person.note && <p className="mt-1 text-[11px] text-muted-foreground">{person.note}</p>}
        </div>
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" onClick={() => setOpen((value) => !value)}>
            <CalendarClock /> Schedule
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy === `end-${person.linkId}`}
            onClick={() => {
              if (window.confirm(`End supervision with ${person.name}?`)) {
                void run(`end-${person.linkId}`, () => endSupervisionLinkAction(person.linkId));
              }
            }}
          >
            End
          </Button>
        </div>
      </div>
      {open && (
        <div className="space-y-2 rounded-[4px] bg-muted/40 p-2.5">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Session title</Label>
              <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Progress review" />
            </div>
            <div className="space-y-1">
              <Label>Date and time</Label>
              <Input type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Agenda (optional)</Label>
            <Input value={agenda} onChange={(event) => setAgenda(event.target.value)} placeholder="What you will cover" />
          </div>
          <Button
            size="sm"
            disabled={!title.trim() || !when}
            onClick={async () => {
              const done = await run(`schedule-${person.linkId}`, () =>
                scheduleSupervisionSessionAction({
                  linkId: person.linkId,
                  title,
                  agenda: agenda || undefined,
                  scheduledAt: new Date(when).toISOString(),
                })
              );
              if (done) {
                setOpen(false);
                setTitle("");
                setWhen("");
                setAgenda("");
              }
            }}
          >
            Schedule session
          </Button>
        </div>
      )}
    </div>
  );
}

function CompleteSession({
  sessionId,
  busy,
  run,
}: {
  sessionId: string;
  busy: string | null;
  run: (key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => Promise<boolean>;
}) {
  const [notes, setNotes] = React.useState("");
  const [open, setOpen] = React.useState(false);
  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Close with notes
      </Button>
    );
  }
  return (
    <div className="w-full space-y-2">
      <textarea
        className="min-h-20 w-full rounded-[4px] border border-input bg-background px-2 py-1.5 text-[12px]"
        value={notes}
        maxLength={4000}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="What was discussed, what was agreed, next steps"
      />
      <Button
        size="sm"
        loading={busy === `close-${sessionId}`}
        disabled={!notes.trim()}
        onClick={() => run(`close-${sessionId}`, () => completeSupervisionSessionAction(sessionId, { notes }))}
      >
        Save notes & close
      </Button>
    </div>
  );
}

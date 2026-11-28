"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BarChart3, Lock, Plus, Vote } from "lucide-react";
import { toast } from "sonner";
import type { PollView } from "@/server/services/polls";
import type { ProjectRole } from "@/lib/types";
import { formatDate, timeAgo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/controls";
import { cn } from "@/lib/utils";
import { createPollAction, votePollAction, closePollAction } from "@/server/actions/polls";

const ROLE_OPTIONS: (ProjectRole | "all")[] = ["all", "owner", "manager", "lead", "reviewer", "contributor", "viewer"];

export function PollsView({
  projectId,
  polls,
  canManage,
  pollsAllowed,
  planName,
}: {
  projectId: string;
  polls: PollView[];
  canManage: boolean;
  pollsAllowed: boolean;
  planName: string;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [type, setType] = React.useState<"single" | "multiple">("single");
  const [options, setOptions] = React.useState<string[]>(["", ""]);
  const [closesAt, setClosesAt] = React.useState("");
  const [eligibleRole, setEligibleRole] = React.useState<ProjectRole | "all">("all");
  const [anonymous, setAnonymous] = React.useState(true);
  const [selection, setSelection] = React.useState<Record<string, string[]>>({});

  function toggleOption(poll: PollView, optionId: string) {
    setSelection((prev) => {
      const current = prev[poll.id] ?? poll.myVote;
      if (poll.type === "single") return { ...prev, [poll.id]: [optionId] };
      return {
        ...prev,
        [poll.id]: current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId],
      };
    });
  }

  async function create() {
    setBusy("create");
    const result = await createPollAction(projectId, {
      title,
      description: description || undefined,
      type,
      options: options.filter((option) => option.trim()),
      closesAt: closesAt || null,
      eligibleRole,
      anonymous,
    });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Poll published.");
    setCreateOpen(false);
    setTitle("");
    setDescription("");
    setOptions(["", ""]);
    setClosesAt("");
    router.refresh();
  }

  async function vote(poll: PollView) {
    const chosen = selection[poll.id] ?? poll.myVote;
    if (!chosen.length) {
      toast.error("Select at least one option.");
      return;
    }
    setBusy(`vote-${poll.id}`);
    const result = await votePollAction(projectId, poll.id, chosen);
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message);
      router.refresh();
    }
  }

  async function close(poll: PollView) {
    setBusy(`close-${poll.id}`);
    const result = await closePollAction(projectId, poll.id);
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("Poll closed.");
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold">Polls</h2>
          <p className="text-[12px] text-muted-foreground">Lightweight decisions with transparent results.</p>
        </div>
        {pollsAllowed ? (
          canManage && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus /> New poll
            </Button>
          )
        ) : (
          <Button size="sm" variant="outline" asChild>
            <Link href="/app/billing">
              <Lock /> Premium feature — upgrade
            </Link>
          </Button>
        )}
      </div>

      {!pollsAllowed && polls.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center">
            <BarChart3 className="mx-auto size-6 text-muted-foreground" />
            <p className="mt-2 text-[14px] font-semibold">Polls are a Premium feature</p>
            <p className="mx-auto mt-1 max-w-md text-[12px] text-muted-foreground">
              {planName} plan members can read existing polls, but creating new polls requires Premium. This is enforced
              on the server, not just hidden in the interface.
            </p>
          </CardContent>
        </Card>
      )}

      {polls.length === 0 && pollsAllowed ? (
        <EmptyState
          icon={<Vote className="size-5" />}
          title="No polls yet"
          description="Ask the team a quick question — dates, priorities, or naming decisions."
          action={
            canManage ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus /> Create the first poll
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {polls.map((poll) => {
            const chosen = selection[poll.id] ?? poll.myVote;
            const open = poll.status === "open" && (!poll.closesAt || new Date(poll.closesAt).getTime() > Date.now());
            return (
              <Card key={poll.id}>
                <CardHeader className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-[13px]">{poll.title}</CardTitle>
                    <Badge variant={open ? "success" : "muted"}>{open ? "Open" : "Closed"}</Badge>
                    {poll.anonymous && <Badge variant="outline">Anonymous</Badge>}
                    {poll.eligibleRole !== "all" && <Badge variant="outline">{poll.eligibleRole} only</Badge>}
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    by {poll.createdByName} · {timeAgo(poll.createdAt)}
                    {poll.closesAt ? ` · closes ${formatDate(poll.closesAt, "MMM d, yyyy")}` : ""}
                  </p>
                  {poll.description && <p className="text-[12px]">{poll.description}</p>}
                </CardHeader>
                <CardContent className="space-y-2">
                  {poll.options.map((option) => {
                    const count = poll.counts[option.id] ?? 0;
                    const pct = poll.totalVotes > 0 ? Math.round((count / poll.totalVotes) * 100) : 0;
                    const isMine = chosen.includes(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={!open}
                        onClick={() => toggleOption(poll, option.id)}
                        className={cn(
                          "w-full rounded-[4px] border px-2.5 py-2 text-left transition-colors",
                          isMine ? "border-primary/50 bg-primary/5" : "border-border",
                          open && "hover:bg-muted/40"
                        )}
                        aria-pressed={isMine}
                      >
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className={cn("flex items-center gap-2", isMine && "font-medium")}>
                            <span
                              className={cn(
                                "flex size-3.5 shrink-0 items-center justify-center border",
                                poll.type === "single" ? "rounded-full" : "rounded-[2px]",
                                isMine ? "border-primary bg-primary" : "border-border"
                              )}
                              aria-hidden
                            >
                              {isMine && <span className="size-1.5 rounded-full bg-primary-foreground" />}
                            </span>
                            {option.label}
                          </span>
                          <span className="tabular-nums text-[11px] text-muted-foreground">
                            {count} · {pct}%
                          </span>
                        </div>
                        <Progress value={pct} className="mt-1.5 h-1.5" />
                      </button>
                    );
                  })}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-muted-foreground">
                    <span>{poll.participantCount} voter{poll.participantCount === 1 ? "" : "s"}</span>
                    <div className="flex gap-2">
                      {open && (
                        <Button size="sm" onClick={() => vote(poll)} loading={busy === `vote-${poll.id}`} disabled={!chosen.length}>
                          {poll.myVote.length ? "Update vote" : "Vote"}
                        </Button>
                      )}
                      {open && canManage && (
                        <Button size="sm" variant="ghost" onClick={() => close(poll)} loading={busy === `close-${poll.id}`}>
                          Close
                        </Button>
                      )}
                    </div>
                  </div>
                  {poll.voters && poll.voters.length > 0 && (
                    <p className="text-[10px] text-muted-foreground">
                      Voted: {poll.voters.map((voter) => voter.name).join(", ")}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>New poll</DialogTitle>
            <DialogDescription>Premium feature. Results are shown to everyone who can view the project.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Question" required>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
            </Field>
            <Field label="Context (optional)">
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={1000} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Voting">
                <Select value={type} onValueChange={(v) => setType(v as "single" | "multiple")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="single">Single choice</SelectItem>
                    <SelectItem value="multiple">Multiple choice</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Who can vote">
                <Select value={eligibleRole} onValueChange={(v) => setEligibleRole(v as ProjectRole | "all")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((role) => (
                      <SelectItem key={role} value={role}>
                        {role === "all" ? "All members" : role}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field label="Options" required>
              <div className="space-y-2">
                {options.map((option, index) => (
                  <Input
                    key={index}
                    value={option}
                    onChange={(e) =>
                      setOptions((prev) => prev.map((value, i) => (i === index ? e.target.value : value)))
                    }
                    placeholder={`Option ${index + 1}`}
                    maxLength={120}
                  />
                ))}
                {options.length < 12 && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setOptions((prev) => [...prev, ""])}>
                    <Plus /> Add option
                  </Button>
                )}
              </div>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Closes on (optional)">
                <Input type="date" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
              </Field>
              <label className="mt-1 flex items-start gap-2 text-[12px]">
                <input
                  type="checkbox"
                  checked={anonymous}
                  onChange={(e) => setAnonymous(e.target.checked)}
                  className="mt-0.5 accent-[var(--primary)]"
                />
                <span>
                  Anonymous votes
                  <span className="block text-[10px] text-muted-foreground">Counts shown; voter names hidden.</span>
                </span>
              </label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={busy === "create"}>
              Cancel
            </Button>
            <Button
              onClick={create}
              loading={busy === "create"}
              disabled={title.trim().length < 3 || options.filter((o) => o.trim()).length < 2}
            >
              Publish poll
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

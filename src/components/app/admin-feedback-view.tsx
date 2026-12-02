"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Search, Star } from "lucide-react";
import { toast } from "sonner";
import type { FeedbackEntry, FeedbackStatus } from "@/lib/types";
import { FEEDBACK_STATUSES, feedbackStatusLabel } from "@/lib/feedback";
import { formatDateTime } from "@/lib/utils";
import { setFeedbackStatusAction } from "@/server/actions/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";

const STATUS_VARIANT: Record<FeedbackStatus, "default" | "info" | "warning" | "success" | "muted" | "destructive"> = {
  received: "info",
  in_consideration: "default",
  thinking: "warning",
  in_progress: "default",
  done: "success",
  canceled: "muted",
};

export function AdminFeedbackView({ entries, canManage }: { entries: FeedbackEntry[]; canManage: boolean }) {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [kind, setKind] = React.useState("all");
  const [drafts, setDrafts] = React.useState<Record<string, { status: FeedbackStatus; note: string }>>({});
  const [busy, setBusy] = React.useState<string | null>(null);

  const filtered = entries.filter((entry) => {
    if (status !== "all" && entry.status !== status) return false;
    if (kind !== "all" && entry.kind !== kind) return false;
    const needle = q.trim().toLowerCase();
    if (needle && !`${entry.name} ${entry.email} ${entry.message}`.toLowerCase().includes(needle)) return false;
    return true;
  });

  function draftFor(entry: FeedbackEntry) {
    return drafts[entry.id] ?? { status: entry.status, note: entry.adminNote ?? "" };
  }

  async function save(entry: FeedbackEntry) {
    const draft = draftFor(entry);
    setBusy(entry.id);
    const result = await setFeedbackStatusAction({ feedbackId: entry.id, status: draft.status, note: draft.note });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Feedback updated.");
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[entry.id];
      return next;
    });
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search by member, email or text"
            className="pl-8"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {FEEDBACK_STATUSES.map((entry) => (
              <SelectItem key={entry.value} value={entry.value}>
                {entry.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={kind} onValueChange={setKind}>
          <SelectTrigger className="sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="feedback">Feedback</SelectItem>
            <SelectItem value="feature_request">Feature requests</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No feedback matches" description="Try another filter or clear the search." />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((entry) => {
            const draft = draftFor(entry);
            return (
              <Card key={entry.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="muted">{entry.kind === "feature_request" ? "Feature request" : "Feedback"}</Badge>
                      <Badge variant={STATUS_VARIANT[entry.status]}>{feedbackStatusLabel(entry.status)}</Badge>
                      {entry.rating && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-amber-600 dark:text-amber-400">
                          {Array.from({ length: entry.rating }).map((_, index) => (
                            <Star key={index} className="size-3 fill-current" />
                          ))}
                          <span className="ml-1 text-muted-foreground">{entry.rating}/5</span>
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {entry.name} · {entry.email} · {formatDateTime(entry.createdAt)}
                    </span>
                  </div>

                  <p className="whitespace-pre-wrap text-[12px] leading-5 text-foreground">{entry.message}</p>

                  {entry.answers.length > 0 && (
                    <dl className="grid gap-1 text-[11px] text-muted-foreground sm:grid-cols-2">
                      {entry.answers.map((answer) => (
                        <div key={answer.question} className="flex gap-1.5 rounded-[3px] bg-muted/40 px-2 py-1">
                          <dt className="min-w-0 flex-1 truncate">{answer.question}</dt>
                          <dd className="shrink-0 font-medium text-foreground">{answer.answer}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {canManage ? (
                    <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row">
                      <Select
                        value={draft.status}
                        onValueChange={(value) =>
                          setDrafts((prev) => ({ ...prev, [entry.id]: { ...draft, status: value as FeedbackStatus } }))
                        }
                      >
                        <SelectTrigger className="sm:w-48">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {FEEDBACK_STATUSES.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Textarea
                        value={draft.note}
                        onChange={(event) =>
                          setDrafts((prev) => ({ ...prev, [entry.id]: { ...draft, note: event.target.value } }))
                        }
                        rows={1}
                        maxLength={1000}
                        placeholder="Optional note shown to the member"
                        className="min-h-9 flex-1 text-[12px]"
                      />
                      <Button onClick={() => save(entry)} loading={busy === entry.id} disabled={busy === entry.id}>
                        <Check /> Update
                      </Button>
                    </div>
                  ) : (
                    entry.adminNote && (
                      <p className="rounded-[3px] border border-primary/20 bg-primary/5 px-2 py-1.5 text-[11px]">
                        Team note: {entry.adminNote}
                      </p>
                    )
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

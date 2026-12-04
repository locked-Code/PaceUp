"use client";

import * as React from "react";
import { Loader2, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import type { OutboxRow } from "@/lib/mail";
import { flushOutboxAction } from "@/server/actions/admin-email";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const STATUSES = ["all", "queued", "failed", "sending", "sent"] as const;
type StatusFilter = (typeof STATUSES)[number];

const STATUS_STYLES: Record<string, string> = {
  queued: "border-border bg-muted text-foreground",
  failed: "border-destructive/40 bg-destructive/10 text-destructive",
  sending: "border-primary/30 bg-primary/10 text-primary",
  sent: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

function formatTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

export function AdminEmailView({
  rows,
  summary,
  configured,
}: {
  rows: OutboxRow[];
  summary: { queued: number; sending: number; sent: number; failed: number; total: number };
  configured: boolean;
}) {
  const [filter, setFilter] = React.useState<StatusFilter>("all");
  const [pending, startTransition] = React.useTransition();
  const [busy, setBusy] = React.useState<"queue" | "failed" | null>(null);

  const visible = filter === "all" ? rows : rows.filter((row) => row.status === filter);

  function flush(includeFailed: boolean) {
    setBusy(includeFailed ? "failed" : "queue");
    startTransition(async () => {
      const result = await flushOutboxAction(includeFailed);
      setBusy(null);
      if (result.ok) toast.success(result.message ?? "Outbox flushed.");
      else toast.error(result.error ?? "Could not flush the outbox.");
    });
  }

  return (
    <div className="space-y-4">
      {!configured && (
        <div className="rounded-[6px] border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-[12px] text-amber-900 dark:text-amber-200">
          <span className="font-semibold">Email delivery is not configured.</span> RESEND_API_KEY is missing on this
          server, so messages are captured in the outbox and never sent. This page will report failures honestly once a
          key is set — no delivery is simulated.
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {(
          [
            ["Total", summary.total],
            ["Queued", summary.queued],
            ["Sending", summary.sending],
            ["Sent", summary.sent],
            ["Failed", summary.failed],
          ] as const
        ).map(([label, value]) => (
          <Card key={label}>
            <CardContent className="p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-[14px]">Outbox</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as StatusFilter)}
              className="h-8 rounded-[4px] border border-border bg-background px-2 text-[12px]"
              aria-label="Filter by status"
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status === "all" ? "All statuses" : status}
                </option>
              ))}
            </select>
            <Button size="sm" variant="outline" onClick={() => flush(false)} disabled={pending || !configured}>
              {busy === "queue" ? <Loader2 className="animate-spin" /> : <Send />} Send queued now
            </Button>
            <Button size="sm" variant="outline" onClick={() => flush(true)} disabled={pending || !configured}>
              {busy === "failed" ? <Loader2 className="animate-spin" /> : <RefreshCw />} Retry failed
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {visible.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">
              {rows.length === 0 ? "The outbox is empty — no email has been generated yet." : "No messages match this filter."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[12px]">
                <thead className="border-y border-border bg-muted/40 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Created</th>
                    <th className="px-3 py-2 font-semibold">To</th>
                    <th className="px-3 py-2 font-semibold">Subject</th>
                    <th className="px-3 py-2 font-semibold">Kind</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Attempts</th>
                    <th className="px-3 py-2 font-semibold">Last error</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <tr key={row.id} className="border-b border-border/60 last:border-0">
                      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{formatTime(row.createdAt)}</td>
                      <td className="max-w-[200px] truncate px-3 py-2" title={row.to}>
                        {row.to}
                      </td>
                      <td className="max-w-[220px] truncate px-3 py-2" title={row.subject ?? ""}>
                        {row.subject ?? <span className="text-muted-foreground">(no subject · SMS)</span>}
                      </td>
                      <td className="px-3 py-2">
                        <span className="rounded-[3px] border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                          {row.channel}:{row.kind}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={cn(
                            "rounded-[3px] border px-1.5 py-0.5 text-[10px] font-semibold uppercase",
                            STATUS_STYLES[row.status] ?? STATUS_STYLES.queued
                          )}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 tabular-nums">{row.attempts ?? 0}</td>
                      <td className="max-w-[260px] truncate px-3 py-2 text-destructive" title={row.error ?? ""}>
                        {row.error ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
            Bodies are never shown here: they can contain sign-in links and one-time codes. Retries stop after 5
            attempts per message. Showing the most recent {rows.length} of {summary.total}.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

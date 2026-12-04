"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Star, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import type { ProjectBudgetView } from "@/server/services/ledger";
import type { LedgerKind } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { Money } from "@/components/currency/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addLedgerEntryAction, deleteLedgerEntryAction, rateProjectAction } from "@/server/actions/ledger";

const KIND_LABEL: Record<LedgerKind, string> = {
  investment: "Investment",
  expense: "Expense",
  revenue: "Revenue",
};

const KIND_VARIANT: Record<LedgerKind, "info" | "warning" | "success"> = {
  investment: "info",
  expense: "warning",
  revenue: "success",
};

export function BudgetView({ projectId, budget }: { projectId: string; budget: ProjectBudgetView }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [addOpen, setAddOpen] = React.useState(false);
  const [kind, setKind] = React.useState<LedgerKind>("expense");
  const [amount, setAmount] = React.useState("");
  const [note, setNote] = React.useState("");
  const [occurredAt, setOccurredAt] = React.useState(new Date().toISOString().slice(0, 10));
  const [score, setScore] = React.useState(budget.rating.mine?.score ?? 0);
  const [comment, setComment] = React.useState(budget.rating.mine?.comment ?? "");

  const balance = budget.totals.revenue - budget.totals.expense - budget.totals.investment;

  async function addEntry() {
    setBusy("add");
    const result = await addLedgerEntryAction(projectId, {
      kind,
      amountCents: Math.round(Number(amount) * 100),
      note,
      occurredAt,
    });
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success(result.message ?? "Entry recorded.");
    setAddOpen(false);
    setAmount("");
    setNote("");
    router.refresh();
  }

  async function removeEntry(entryId: string) {
    if (!window.confirm("Delete this ledger entry? This cannot be undone.")) return;
    setBusy(entryId);
    const result = await deleteLedgerEntryAction(projectId, entryId);
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success(result.message ?? "Entry deleted.");
    router.refresh();
  }

  async function saveRating() {
    if (!score) return toast.error("Pick a score from 1 to 5.");
    setBusy("rating");
    const result = await rateProjectAction(projectId, { score, comment: comment.trim() || null });
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success(result.message ?? "Rating saved.");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-[13px]">
                <Wallet className="size-4" /> Money in and out
              </CardTitle>
              <CardDescription>
                Record investments, expenses and revenue for this project. Amounts are stored in USD and displayed in your
                chosen currency. Only the owner, managers and leads can see and edit the ledger.
              </CardDescription>
            </div>
            {budget.canManage && (
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <Plus /> Add entry
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!budget.canManage ? (
            <p className="text-[12px] text-muted-foreground">
              The financial ledger is visible to the project owner, managers and leads. You can still rate the project
              below.
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <MiniTotal label="Investment" cents={budget.totals.investment} />
                <MiniTotal label="Expenses" cents={budget.totals.expense} />
                <MiniTotal label="Revenue" cents={budget.totals.revenue} />
                <MiniTotal label="Balance" cents={balance} highlight={balance < 0} />
              </div>
              {budget.entries.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">No entries yet.</p>
              ) : (
                <div className="overflow-hidden rounded-[4px] border border-border">
                  <table className="w-full text-left text-[12px]">
                    <thead className="bg-muted/40 text-[10px] uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-medium">Date</th>
                        <th className="px-3 py-2 font-medium">Kind</th>
                        <th className="px-3 py-2 font-medium">Note</th>
                        <th className="px-3 py-2 font-medium">Recorded by</th>
                        <th className="px-3 py-2 text-right font-medium">Amount</th>
                        <th className="px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {budget.entries.map((entry) => (
                        <tr key={entry.id} className="border-t border-border">
                          <td className="px-3 py-2 text-muted-foreground">{formatDate(entry.occurredAt, "MMM d, yyyy")}</td>
                          <td className="px-3 py-2">
                            <Badge variant={KIND_VARIANT[entry.kind]}>{KIND_LABEL[entry.kind]}</Badge>
                          </td>
                          <td className="max-w-[260px] px-3 py-2">{entry.note}</td>
                          <td className="px-3 py-2 text-[11px] text-muted-foreground">{entry.createdByName}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            <Money cents={entry.amountCents} />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label="Delete entry"
                              disabled={busy === entry.id}
                              onClick={() => removeEntry(entry.id)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[13px]">Project rating</CardTitle>
          <CardDescription>
            One rating per member. {budget.rating.count > 0
              ? `${budget.rating.average?.toFixed(1)} / 5 from ${budget.rating.count} rating${budget.rating.count === 1 ? "" : "s"}.`
              : "No ratings yet."}{" "}
            Comments are shown only as an aggregate score; identities are not ranked.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                aria-label={`${value} star${value === 1 ? "" : "s"}`}
                onClick={() => setScore(value)}
                className={value <= score ? "text-amber-500" : "text-muted-foreground/40"}
              >
                <Star className="size-5" fill={value <= score ? "currentColor" : "none"} />
              </button>
            ))}
            <span className="ml-2 text-[12px] text-muted-foreground">{score ? `${score}/5 selected` : "Tap to rate"}</span>
          </div>
          <Field label="Comment (optional)">
            <textarea
              value={comment}
              maxLength={500}
              rows={2}
              onChange={(event) => setComment(event.target.value)}
              className="w-full rounded-[4px] border border-border bg-background px-2.5 py-2 text-[12px]"
              placeholder="What went well, what could improve…"
            />
          </Field>
          <Button size="sm" onClick={saveRating} loading={busy === "rating"} disabled={!score}>
            Save rating
          </Button>
        </CardContent>
      </Card>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add ledger entry</DialogTitle>
            <DialogDescription>These figures are visible to project leadership only.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Kind">
              <Select value={kind} onValueChange={(value) => setKind(value as LedgerKind)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="investment">Investment</SelectItem>
                  <SelectItem value="expense">Expense</SelectItem>
                  <SelectItem value="revenue">Revenue</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Amount (USD)">
              <Input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="250.00" />
            </Field>
            <Field label="Date">
              <Input type="date" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Note">
                <Input value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder="Domain renewal, client deposit…" />
              </Field>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={addEntry}
              loading={busy === "add"}
              disabled={!note.trim() || !(Number(amount) > 0)}
            >
              Record entry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MiniTotal({ label, cents, highlight }: { label: string; cents: number; highlight?: boolean }) {
  return (
    <div className="rounded-[4px] border border-border p-2.5">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-0.5 text-[15px] font-semibold tabular-nums ${highlight ? "text-red-500" : ""}`}>
        <Money cents={cents} />
      </p>
    </div>
  );
}

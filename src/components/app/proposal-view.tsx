"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import type { ProjectProposal } from "@/server/services/proposals";
import { applyProjectProposalAction, generateProjectProposalAction } from "@/server/actions/proposals";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/utils";

export function ProposalView({
  projectId,
  phases,
  batches,
  canApply,
}: {
  projectId: string;
  phases: { id: string; title: string }[];
  batches: { id: string; title: string; phaseId: string }[];
  canApply: boolean;
}) {
  const router = useRouter();
  const [proposal, setProposal] = React.useState<ProjectProposal | null>(null);
  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const [phaseId, setPhaseId] = React.useState(phases[0]?.id ?? "");
  const [batchId, setBatchId] = React.useState(batches[0]?.id ?? "");
  const [busy, setBusy] = React.useState<"generate" | "apply" | null>(null);

  const batchesForPhase = batches.filter((batch) => batch.phaseId === phaseId);
  const effectiveBatch = batchesForPhase.some((batch) => batch.id === batchId) ? batchId : batchesForPhase[0]?.id ?? "";

  async function generate() {
    setBusy("generate");
    setProposal(null);
    setSelected(new Set());
    const result = await generateProjectProposalAction(projectId);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const next = result.data ?? null;
    setProposal(next);
    setSelected(new Set((next?.tasks ?? []).map((_, index) => index)));
    toast.success(result.message);
  }

  async function apply() {
    if (!proposal || !effectiveBatch) return;
    const tasks = proposal.tasks.filter((_, index) => selected.has(index));
    if (tasks.length === 0) {
      toast.error("Select at least one proposed task.");
      return;
    }
    if (!window.confirm(`Create ${tasks.length} task${tasks.length === 1 ? "" : "s"} assigned to you? You can edit them afterwards.`)) {
      return;
    }
    setBusy("apply");
    const result = await applyProjectProposalAction(projectId, { phaseId, batchId: effectiveBatch, tasks });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message);
    setProposal(null);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Sparkles className="size-4" /> Project proposal
          </CardTitle>
          <CardDescription>
            The assistant reads this project&apos;s plan, tasks and blockers and proposes concrete tasks. Nothing is created
            until you review the list, choose a batch and confirm. AI output is advisory — check every title and estimate.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button onClick={generate} loading={busy === "generate"}>
            <Wand2 /> {proposal ? "Generate a new proposal" : "Generate proposal"}
          </Button>
          {!canApply && (
            <p className="text-[11px] text-muted-foreground">
              You can generate and read proposals, but only members with task-creation permission can apply them.
            </p>
          )}
        </CardContent>
      </Card>

      {proposal && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Review before applying</CardTitle>
            <CardDescription>{proposal.summary || "The assistant proposed the following tasks."}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-[12px]">
                <span className="font-medium">Phase</span>
                <select
                  className="w-full rounded-[4px] border border-border bg-background px-2 py-1.5"
                  value={phaseId}
                  onChange={(event) => {
                    setPhaseId(event.target.value);
                    setBatchId("");
                  }}
                >
                  {phases.map((phase) => (
                    <option key={phase.id} value={phase.id}>
                      {phase.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[12px]">
                <span className="font-medium">Batch</span>
                <select
                  className="w-full rounded-[4px] border border-border bg-background px-2 py-1.5"
                  value={effectiveBatch}
                  onChange={(event) => setBatchId(event.target.value)}
                >
                  {batchesForPhase.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <Notice variant="info" title="How applying works">
              Tasks are created in the chosen batch, assigned to you, and scheduled inside the batch dates. Project owners are
              notified. You can edit or delete each task afterwards.
            </Notice>

            <ul className="space-y-2">
              {proposal.tasks.map((task, index) => {
                const checked = selected.has(index);
                return (
                  <li
                    key={`${task.title}-${index}`}
                    className={cn(
                      "rounded-[6px] border p-3",
                      checked ? "border-primary/30 bg-primary/[0.04]" : "border-border"
                    )}
                  >
                    <label className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={checked}
                        onChange={(event) => {
                          setSelected((current) => {
                            const next = new Set(current);
                            if (event.target.checked) next.add(index);
                            else next.delete(index);
                            return next;
                          });
                        }}
                      />
                      <span className="space-y-1">
                        <span className="block text-[13px] font-medium">{task.title}</span>
                        <span className="block text-[11px] text-muted-foreground">
                          {task.priority} priority · ~{task.estimateHours}h
                        </span>
                        {task.description && (
                          <span className="block text-[12px] text-muted-foreground">{task.description}</span>
                        )}
                        {task.acceptanceCriteria.length > 0 && (
                          <span className="block text-[11px] text-muted-foreground">
                            Done when: {task.acceptanceCriteria.join(" · ")}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={apply} loading={busy === "apply"} disabled={!canApply || !effectiveBatch || selected.size === 0}>
                Apply {selected.size} selected task{selected.size === 1 ? "" : "s"}
              </Button>
              <Button variant="outline" onClick={() => setProposal(null)}>
                Discard proposal
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

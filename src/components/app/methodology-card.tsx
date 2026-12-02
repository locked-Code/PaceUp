"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { GitBranch, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import type { Methodology, Project } from "@/lib/types";
import { METHODOLOGIES } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { switchMethodologyAction } from "@/server/actions/projects";

export function MethodologyCard({ project, canEdit }: { project: Project; canEdit: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = React.useState<Methodology>(project.methodology ?? "hybrid");
  const [applyWorkflow, setApplyWorkflow] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);

  const current = project.methodology ?? "hybrid";
  const changed = selected !== current;

  async function apply() {
    setBusy(true);
    const result = await switchMethodologyAction(project.id, { methodology: selected, applyWorkflow });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Workflow updated.");
    setConfirming(false);
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <GitBranch className="size-4" /> Methodology
        </CardTitle>
        <CardDescription>
          The owner can switch the workflow at any time. Switching never deletes phases, batches or tasks — it changes
          planning defaults and how deadlines roll up.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {METHODOLOGIES.map((method) => {
            const active = selected === method.id;
            return (
              <button
                key={method.id}
                type="button"
                disabled={!canEdit}
                onClick={() => setSelected(method.id)}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  active ? "border-primary bg-primary/[0.06] ring-1 ring-primary/30" : "border-border hover:border-primary/40"
                } ${!canEdit ? "cursor-default opacity-80" : ""}`}
                aria-pressed={active}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold">{method.name}</span>
                  {method.id === current && <span className="text-[10px] uppercase text-muted-foreground">Current</span>}
                </span>
                <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">{method.tagline}</span>
                <span className="mt-1 block text-[11px] leading-4 text-muted-foreground/80">{method.description}</span>
                <span className="mt-1 block text-[11px] leading-4 text-muted-foreground/70">
                  <span className="font-medium text-foreground/80">What changes:</span> {method.effects}
                </span>
              </button>
            );
          })}
        </div>
        {canEdit && (
          <>
            <label className="flex items-center justify-between gap-3 rounded-[4px] border border-border px-3 py-2.5 text-[12.5px]">
              <span>
                Apply the recommended level names and parallel rules
                <span className="block text-[11px] text-muted-foreground">
                  For example Agile renames levels to Sprint → Story and allows parallel sprints. Existing items keep
                  their data.
                </span>
              </span>
              <Switch checked={applyWorkflow} onCheckedChange={setApplyWorkflow} />
            </label>
            <div className="flex justify-end">
              <Button onClick={() => setConfirming(true)} disabled={!changed} loading={busy}>
                <RefreshCw /> Switch methodology
              </Button>
            </div>
          </>
        )}
      </CardContent>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Switch to {METHODOLOGIES.find((m) => m.id === selected)?.name}?</DialogTitle>
            <DialogDescription>
              The change is recorded in the activity log and audit trail. All existing phases, batches and tasks stay
              exactly where they are.
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-[4px] border border-border bg-muted/40 px-3 py-2 text-[12px] text-muted-foreground">
            {METHODOLOGIES.find((m) => m.id === selected)?.effects}
            {applyWorkflow ? " The recommended level names and parallel rules will be applied." : " Existing level names and parallel rules stay as they are."}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={apply} loading={busy}>
              Switch workflow
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
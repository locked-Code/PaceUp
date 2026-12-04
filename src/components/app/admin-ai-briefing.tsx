"use client";

import * as React from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { formatBytes, formatMoney } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { generateAdminBriefingAction } from "@/server/actions/insights";

export function AdminAiBriefing({
  metrics,
}: {
  metrics: {
    users: number;
    activeUsers: number;
    projects: number;
    activeProjects: number;
    mrrCents: number;
    aiCostCents: number;
    storageBytes: number;
  };
}) {
  const [busy, setBusy] = React.useState(false);
  const [text, setText] = React.useState<string | null>(null);

  async function generate() {
    setBusy(true);
    const result = await generateAdminBriefingAction();
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setText(result.data?.text ?? "");
    toast.success(result.message ?? "Briefing generated.");
  }

  const activePct = metrics.users ? Math.round((metrics.activeUsers / metrics.users) * 100) : 0;
  const projectPct = metrics.projects ? Math.round((metrics.activeProjects / metrics.projects) * 100) : 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-[13px]">
              <Sparkles className="size-4" /> Platform briefing
            </CardTitle>
            <CardDescription>
              Read-only view of aggregate metrics with an optional AI narrative. The assistant cannot change anything.
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={generate} loading={busy}>
            Generate briefing
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <MiniBar label="Active members" value={`${metrics.activeUsers}/${metrics.users}`} pct={activePct} />
          <MiniBar label="Active projects" value={`${metrics.activeProjects}/${metrics.projects}`} pct={projectPct} />
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">MRR · AI cost</p>
            <p className="text-[13px] font-semibold">
              {formatMoney(metrics.mrrCents, "USD")} <span className="font-normal text-muted-foreground">·</span>{" "}
              {formatMoney(metrics.aiCostCents, "USD")}
            </p>
            <p className="text-[10px] text-muted-foreground">Storage {formatBytes(metrics.storageBytes)}</p>
          </div>
        </div>
        <Alert variant="info">
          <span>AI output is advisory and cannot be used to suspend, penalize or automatically message anyone.</span>
        </Alert>
        {text ? (
          <>
            <Badge variant="muted">Advisory draft</Badge>
            <div className="whitespace-pre-wrap rounded-[4px] border border-border bg-muted/30 p-3 text-[12px] leading-relaxed">
              {text}
            </div>
            <Button size="sm" variant="ghost" onClick={() => setText(null)}>
              Clear
            </Button>
          </>
        ) : (
          <p className="text-[12px] text-muted-foreground">No briefing generated yet.</p>
        )}
      </CardContent>
    </Card>
  );
}

function MiniBar({ label, value, pct }: { label: string; value: string; pct: number }) {
  return (
    <div className="space-y-1">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-[13px] font-semibold tabular-nums">{value}</p>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, Math.min(100, pct))}%` }} />
      </div>
    </div>
  );
}

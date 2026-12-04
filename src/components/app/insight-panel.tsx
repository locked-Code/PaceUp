"use client";

import * as React from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import {
  generateInstitutionInsightsAction,
  generateOrganizationInsightsAction,
  generateSupervisionInsightsAction,
} from "@/server/actions/insights";

const ACTIONS = {
  organization: generateOrganizationInsightsAction,
  institution: generateInstitutionInsightsAction,
  supervision: generateSupervisionInsightsAction,
} as const;

export function InsightPanel({
  kind,
  title,
}: {
  kind: keyof typeof ACTIONS;
  title: string;
}) {
  const [busy, setBusy] = React.useState(false);
  const [text, setText] = React.useState<string | null>(null);

  async function generate() {
    setBusy(true);
    const result = await ACTIONS[kind]();
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setText(result.data?.text ?? "");
    toast.success(result.message ?? "Insights generated.");
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-[13px]">
              <Sparkles className="size-4" /> {title}
            </CardTitle>
            <CardDescription>
              Read-only analysis computed from server metrics. Output is advisory only — it cannot change settings, rank
              people, or trigger any action.
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={generate} loading={busy}>
            Generate
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <Alert variant="info">
          <span>AI output can be wrong or incomplete. A person must verify it before acting. Never used to penalize anyone.</span>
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
          <p className="text-[12px] text-muted-foreground">No insights generated yet.</p>
        )}
      </CardContent>
    </Card>
  );
}

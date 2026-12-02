"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardCopy, Sparkles, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import type { AiFeature } from "@/lib/ai";
import type { AiResult } from "@/server/services/ai";
import { formatMoney, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/controls";
import { Badge } from "@/components/ui/badge";
import { runAiAction } from "@/server/actions/ai";
import { UPGRADE_CTA, ctaForCode, notifyError } from "@/lib/notify-client";

const GROUPS = ["Planning", "Delivery", "Communication", "Growth"] as const;

const SUGGESTIONS = [
  "Keep it short and skimmable",
  "Focus on risks and blockers",
  "Write for an executive audience",
  "Use plain language, no jargon",
  "Add next steps with owners",
];

export function AiStudioView({
  features,
  projects,
  used,
  limit,
  configured,
  aiEnabled,
}: {
  features: AiFeature[];
  projects: { id: string; title: string }[];
  used: number;
  limit: number;
  configured: boolean;
  aiEnabled: boolean;
}) {
  const [featureId, setFeatureId] = React.useState(features[0]?.id ?? "");
  const [projectId, setProjectId] = React.useState(projects[0]?.id ?? "");
  const [prompt, setPrompt] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<AiResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [errorCode, setErrorCode] = React.useState<string | undefined>();
  const router = useRouter();

  const feature = features.find((f) => f.id === featureId) ?? features[0];
  const needsProject = feature?.context !== "freeform";
  const quotaPct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const exhausted = used >= limit;
  const blocked = !configured || !aiEnabled || exhausted;

  async function generate() {
    if (!feature) return;
    setBusy(true);
    setError(null);
    setErrorCode(undefined);
    const response = await runAiAction(feature.id, {
      projectId: needsProject ? projectId : undefined,
      prompt: prompt.trim() || undefined,
    });
    setBusy(false);
    if (!response.ok) {
      setError(response.error);
      setErrorCode(response.code);
      if (ctaForCode(response.code)) {
        notifyError("Draft not generated", { description: response.error, cta: UPGRADE_CTA });
      } else {
        toast.error(response.error);
      }
      return;
    }
    setResult(response.data ?? null);
    toast.success("Draft ready — review it before use.", { id: "ai-generated" });
    router.refresh();
  }

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      toast.success("Copied to clipboard.");
    } catch {
      toast.error("Clipboard is unavailable in this browser.");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <div className="space-y-4">
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-muted-foreground">Monthly AI quota</span>
              <span className="tabular-nums">
                {used} / {limit}
              </span>
            </div>
            <Progress value={quotaPct} className={exhausted ? "bg-red-500/20" : undefined} />
            <p className="text-[10px] text-muted-foreground">
              AI assists are counted per successful request. Costs are tracked server-side.
            </p>
          </CardContent>
        </Card>

        {GROUPS.map((group) => {
          const groupFeatures = features.filter((f) => f.group === group);
          if (!groupFeatures.length) return null;
          return (
            <div key={group}>
              <p className="label-caps mb-1.5">{group}</p>
              <div className="space-y-1">
                {groupFeatures.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setFeatureId(item.id);
                      setResult(null);
                      setError(null);
                    }}
                    className={cn(
                      "w-full rounded-[4px] border px-2.5 py-2 text-left text-[12px] transition-colors",
                      featureId === item.id
                        ? "border-primary/40 bg-primary/5 text-foreground"
                        : "border-transparent text-muted-foreground hover:border-border hover:bg-muted/40"
                    )}
                    aria-pressed={featureId === item.id}
                  >
                    <span className="block font-medium">{item.label}</span>
                    <span className="block text-[10px] leading-4">{item.description}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="space-y-4">
        <Alert variant="info">
          <Sparkles />
          <span>
            AI output is a suggestion only. It never edits project data, changes task statuses, or affects a member’s
            standing — a person decides what to use. Do not paste confidential third-party data you lack rights to send.
          </span>
        </Alert>

        {!configured && (
          <Alert variant="warning">
            <TriangleAlert />
            <span>
              Gemini is not configured on this deployment. Set <code className="font-mono">GEMINI_API_KEY</code> on the
              server (never in browser code) to enable AI assists.
            </span>
          </Alert>
        )}
        {configured && !aiEnabled && (
          <Alert variant="warning">
            <TriangleAlert />
            <span>AI is currently disabled platform-wide by an administrator.</span>
          </Alert>
        )}
        {exhausted && (
          <Alert variant="warning">
            <TriangleAlert />
            <span>You have used your monthly AI quota. It resets at the start of next month, or upgrade for more.</span>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-[14px]">{feature?.label}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-[12px] text-muted-foreground">{feature?.description}</p>
            {needsProject && (
              <Field label="Project context" required hint="Only data from this project is sent to the model.">
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a project" />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field
              label={feature?.context === "freeform" ? "Your details" : "Extra instructions (optional)"}
              required={feature?.context === "freeform"}
            >
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                    event.preventDefault();
                    if (!blocked) void generate();
                  }
                }}
                rows={feature?.context === "freeform" ? 6 : 3}
                maxLength={6000}
                placeholder={
                  feature?.context === "freeform"
                    ? "Paste the notes / draft / details you want help with…"
                    : "Anything specific to focus on? (optional)"
                }
              />
            </Field>
            <div className="flex flex-wrap gap-1.5" aria-label="Prompt suggestions">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() =>
                    setPrompt((prev) => (prev.includes(suggestion) ? prev : `${prev ? `${prev.trim()} ` : ""}${suggestion}.`))
                  }
                  className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
                >
                  {suggestion}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-muted-foreground">{prompt.length}/6000 · Ctrl/⌘ + Enter to generate</span>
              <span className="text-[11px] text-muted-foreground">This uses one AI request.</span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                onClick={generate}
                loading={busy}
                disabled={blocked || (needsProject && !projectId) || (feature?.context === "freeform" && prompt.trim().length < 10)}
              >
                <Sparkles /> Generate draft
              </Button>
            </div>
            {error && (
              <Alert variant="destructive">
                <TriangleAlert />
                <span className="flex-1">{error}</span>
                {ctaForCode(errorCode) && (
                  <Button size="sm" asChild className="ml-auto self-center">
                    <Link href="/app/billing">View plans</Link>
                  </Button>
                )}
              </Alert>
            )}
          </CardContent>
        </Card>

        {busy && (
          <Card aria-busy="true" className="overflow-hidden">
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-6 place-items-center rounded-full bg-primary/10 text-primary">
                  <Sparkles className="size-3.5" />
                </span>
                <span className="shimmer-text text-[12px] font-medium">Drafting your draft…</span>
              </div>
              <div className="shimmer h-3 w-11/12 rounded bg-muted/60" />
              <div className="shimmer h-3 w-full rounded bg-muted/60" />
              <div className="shimmer h-3 w-4/5 rounded bg-muted/60" />
              <div className="shimmer h-3 w-2/3 rounded bg-muted/60" />
            </CardContent>
          </Card>
        )}

        {result && (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-full bg-primary/10 text-primary">
                  <Sparkles className="size-4" />
                </span>
                <div>
                  <CardTitle className="text-[13px]">PaceUp assistant</CardTitle>
                  <p className="text-[10px] text-muted-foreground">Gemini draft · suggestion only</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="muted">
                  {result.inputTokens} in · {result.outputTokens} out · {formatMoney(result.costCents, "USD")}
                </Badge>
                <Button size="sm" variant="outline" onClick={copy}>
                  <ClipboardCopy /> Copy
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="whitespace-pre-wrap rounded-lg border border-primary/20 bg-primary/[0.04] p-3 text-[13px] leading-6">
                {result.text}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Review before use. Nothing has been written to your project automatically.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

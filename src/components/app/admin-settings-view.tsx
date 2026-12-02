"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { CostAssumptions, PlatformSettings } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Alert, Field } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { updatePlatformSettingsAction } from "@/server/actions/admin";

const COST_LABELS: Record<keyof CostAssumptions, string> = {
  cloudinaryStoragePerGbCents: "Object storage (¢/GB)",
  cloudinaryBandwidthPerGbCents: "Object storage delivery (¢/GB)",
  cloudinaryTransformPer1kCents: "Image transforms (¢/1k)",
  cloudinaryVideoPerMinCents: "Video processing (¢/min)",
  firestoreStoragePerGbCents: "Firestore storage (¢/GB)",
  firestoreReadPer100kCents: "Firestore reads (¢/100k)",
  firestoreWritePer100kCents: "Firestore writes (¢/100k)",
  firestoreIndexPerGbCents: "Firestore indexes (¢/GB)",
  hostingMonthlyCents: "Hosting (¢/mo)",
  backupsMonthlyCents: "Backups (¢/mo)",
  paymentFeePct: "Payment fee (%)",
  fxPct: "FX buffer (%)",
  taxPct: "Tax buffer (%)",
  overheadPct: "Overhead (%)",
  reservePct: "Reserve (%)",
  geminiInputPer1MCents: "Gemini input (¢/1M tokens)",
  geminiOutputPer1MCents: "Gemini output (¢/1M tokens)",
};

export function AdminSettingsView({ settings }: { settings: PlatformSettings }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [form, setForm] = React.useState({
    supportEmail: settings.supportEmail,
    targetMarginPct: String(settings.targetMarginPct),
    gracePeriodDays: String(settings.gracePeriodDays),
    retentionDays: String(settings.retentionDays),
    maxFileSizeMb: String(settings.maxFileSizeMb),
    maxAssigneesPerTask: String(settings.maxAssigneesPerTask),
    aiEnabled: settings.aiEnabled,
    maintenanceMode: settings.maintenanceMode,
    announcement: settings.announcement ?? "",
    sponsorEnabled: settings.sponsorEnabled ?? true,
    sponsorLabel: settings.sponsorLabel ?? "Sponsored",
    sponsorTitle: settings.sponsorTitle ?? "",
    sponsorBody: settings.sponsorBody ?? "",
    sponsorHref: settings.sponsorHref ?? "",
    sponsorImageUrl: settings.sponsorImageUrl ?? "",
    trackingAllowlist: (settings.trackingAllowlist ?? []).join("\n"),
    costAssumptions: Object.fromEntries(
      (Object.keys(COST_LABELS) as (keyof CostAssumptions)[]).map((key) => [key, String(settings.costAssumptions[key])])
    ) as Record<keyof CostAssumptions, string>,
  });

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await updatePlatformSettingsAction({
      supportEmail: form.supportEmail,
      targetMarginPct: Number(form.targetMarginPct),
      gracePeriodDays: Number(form.gracePeriodDays),
      retentionDays: Number(form.retentionDays),
      maxFileSizeMb: Number(form.maxFileSizeMb),
      maxAssigneesPerTask: Number(form.maxAssigneesPerTask),
      aiEnabled: form.aiEnabled,
      maintenanceMode: form.maintenanceMode,
      announcement: form.announcement.trim() || null,
      sponsorEnabled: form.sponsorEnabled,
      sponsorLabel: form.sponsorLabel,
      sponsorTitle: form.sponsorTitle,
      sponsorBody: form.sponsorBody,
      sponsorHref: form.sponsorHref,
      sponsorImageUrl: form.sponsorImageUrl.trim() || null,
      trackingAllowlist: form.trackingAllowlist
        .split("\n")
        .map((host) => host.trim())
        .filter(Boolean),
      costAssumptions: Object.fromEntries(
        (Object.keys(COST_LABELS) as (keyof CostAssumptions)[]).map((key) => [key, Number(form.costAssumptions[key])])
      ),
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Settings saved.");
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>General</CardTitle>
            <CardDescription>Support contact and the console announcement banner.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Support email">
              <Input value={form.supportEmail} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} />
            </Field>
            <Field label="Announcement" hint="Shown to every signed-in member in their console. Leave blank to hide.">
              <Textarea
                value={form.announcement}
                onChange={(e) => setForm({ ...form, announcement: e.target.value })}
                placeholder="Scheduled maintenance on Saturday 02:00–03:00 UTC"
                maxLength={500}
              />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Guardrails & limits</CardTitle>
            <CardDescription>Applies platform-wide; server-side checks enforce these values.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-[4px] border border-border px-3 py-2.5">
              <div>
                <p className="text-[13px] font-medium">AI assistant enabled</p>
                <p className="text-[12px] text-muted-foreground">When off, every AI feature returns a clear refusal.</p>
              </div>
              <Switch checked={form.aiEnabled} onCheckedChange={(checked) => setForm({ ...form, aiEnabled: checked })} />
            </div>
            <div className="flex items-center justify-between rounded-[4px] border border-border px-3 py-2.5">
              <div>
                <p className="text-[13px] font-medium">Maintenance mode</p>
                <p className="text-[12px] text-muted-foreground">Shows an admin-only banner flag in this build; no silent data loss.</p>
              </div>
              <Switch
                checked={form.maintenanceMode}
                onCheckedChange={(checked) => setForm({ ...form, maintenanceMode: checked })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Max file size (MB)">
                <Input inputMode="numeric" value={form.maxFileSizeMb} onChange={(e) => setForm({ ...form, maxFileSizeMb: e.target.value })} />
              </Field>
              <Field label="Max assignees / task">
                <Input
                  inputMode="numeric"
                  value={form.maxAssigneesPerTask}
                  onChange={(e) => setForm({ ...form, maxAssigneesPerTask: e.target.value })}
                />
              </Field>
              <Field label="Grace period (days)">
                <Input
                  inputMode="numeric"
                  value={form.gracePeriodDays}
                  onChange={(e) => setForm({ ...form, gracePeriodDays: e.target.value })}
                />
              </Field>
              <Field label="Retention (days)">
                <Input
                  inputMode="numeric"
                  value={form.retentionDays}
                  onChange={(e) => setForm({ ...form, retentionDays: e.target.value })}
                />
              </Field>
              <Field label="Target gross margin (%)" hint="Used for recommended package prices.">
                <Input
                  inputMode="decimal"
                  value={form.targetMarginPct}
                  onChange={(e) => setForm({ ...form, targetMarginPct: e.target.value })}
                />
              </Field>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Sponsor card</CardTitle>
            <CardDescription>
              Shown only to Free-plan members in their console and on marketing pages. Pro, Premium, Max and Crown are
              ad-free. Leave the title blank to hide the card even when enabled.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-[4px] border border-border px-3 py-2.5">
              <div>
                <p className="text-[13px] font-medium">Sponsor card enabled</p>
                <p className="text-[12px] text-muted-foreground">Paid plans never see this card.</p>
              </div>
              <Switch checked={form.sponsorEnabled} onCheckedChange={(checked) => setForm({ ...form, sponsorEnabled: checked })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Label">
                <Input value={form.sponsorLabel} onChange={(e) => setForm({ ...form, sponsorLabel: e.target.value })} maxLength={40} />
              </Field>
              <Field label="Link" hint="Internal path or https URL.">
                <Input value={form.sponsorHref} onChange={(e) => setForm({ ...form, sponsorHref: e.target.value })} maxLength={500} />
              </Field>
            </div>
            <Field label="Title">
              <Input value={form.sponsorTitle} onChange={(e) => setForm({ ...form, sponsorTitle: e.target.value })} maxLength={120} />
            </Field>
            <Field label="Body">
              <Textarea value={form.sponsorBody} onChange={(e) => setForm({ ...form, sponsorBody: e.target.value })} maxLength={500} />
            </Field>
            <Field label="Image URL" hint="Optional https image shown beside the text.">
              <Input value={form.sponsorImageUrl} onChange={(e) => setForm({ ...form, sponsorImageUrl: e.target.value })} maxLength={500} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Third-party tracking</CardTitle>
            <CardDescription>
              Allowlist of hostnames PaceUp may load analytics from. Nothing outside this list is loaded, and no script
              is injected from this screen — add the provider&apos;s snippet through your deployment when a hostname is approved.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Field label="Allowed hostnames" hint="One per line, e.g. plausible.io">
              <Textarea
                value={form.trackingAllowlist}
                onChange={(e) => setForm({ ...form, trackingAllowlist: e.target.value })}
                placeholder="plausible.io"
                rows={8}
              />
            </Field>
            <p className="text-[11px] text-muted-foreground">
              {form.trackingAllowlist.split("\n").filter((line) => line.trim()).length} hostname(s) allowed.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cost assumptions</CardTitle>
          <CardDescription>
            Inputs for the cost model. These are editable assumptions, not claims about providers&apos; current list
            prices — verify against contracts and invoices.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {(Object.keys(COST_LABELS) as (keyof CostAssumptions)[]).map((key) => (
            <Field key={key} label={COST_LABELS[key]}>
              <Input
                inputMode="decimal"
                value={form.costAssumptions[key]}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    costAssumptions: { ...prev.costAssumptions, [key]: e.target.value },
                  }))
                }
              />
            </Field>
          ))}
        </CardContent>
      </Card>

      <Alert variant="warning">
        Saving updates the platform defaults immediately. Existing subscriptions keep their recorded plan unless you
        change plan prices, which apply to future invoices only — no retroactive charges.
      </Alert>

      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save platform settings"}
        </Button>
      </div>
    </form>
  );
}

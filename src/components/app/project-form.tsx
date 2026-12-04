"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, Plus, Sparkles, Trash2, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import type { Project } from "@/lib/types";
import { PROJECT_ACCENTS } from "@/lib/accents";
import { HIERARCHY_PRESETS, METHODOLOGIES, PRIORITIES, PROJECT_CATEGORIES, PRIORITY_META } from "@/lib/constants";
import { formatDuration, toDateInput, toTimeInput } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert, Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createProjectAction, updateProjectAction } from "@/server/actions/projects";
import { runAiAction } from "@/server/actions/ai";
import { UPGRADE_CTA, ctaForCode, notifyError } from "@/lib/notify-client";
import { useCurrency } from "@/lib/currency-context";
import type { Methodology } from "@/lib/types";

interface FormState {
  title: string;
  description: string;
  scope: string;
  category: string;
  priority: "low" | "medium" | "high" | "critical";
  visibility: "private" | "members" | "public";
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  timezone: string;
  budget: string;
  currency: string;
  accentColor: string;
  logoDataUrl: string | null;
  methodology: Methodology;
  level1: string;
  level2: string;
  parallelPhases: boolean;
  parallelBatches: boolean;
  objectives: string[];
  deliverables: string[];
  successCriteria: string[];
  risks: string[];
  tags: string[];
  stakeholders: string[];
}

function ChipList({
  label,
  hint,
  values,
  onChange,
  placeholder,
  error,
}: {
  label: string;
  hint?: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  error?: string;
}) {
  const [draft, setDraft] = React.useState("");
  function add() {
    const value = draft.trim();
    if (!value) return;
    if (values.includes(value)) {
      setDraft("");
      return;
    }
    onChange([...values, value]);
    setDraft("");
  }
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
        />
        <Button type="button" variant="outline" size="icon" onClick={add} aria-label={`Add ${label}`}>
          <Plus />
        </Button>
      </div>
      {values.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 pt-0.5">
          {values.map((value) => (
            <li
              key={value}
              className="inline-flex items-center gap-1 rounded-[3px] border border-border bg-muted/60 px-1.5 py-0.5 text-[11px]"
            >
              <span className="max-w-[240px] truncate">{value}</span>
              <button
                type="button"
                onClick={() => onChange(values.filter((v) => v !== value))}
                className="text-muted-foreground hover:text-destructive"
                aria-label={`Remove ${value}`}
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

async function toLogoDataUrl(file: File): Promise<string> {
  if (file.size > 8 * 1024 * 1024) throw new Error("Choose an image under 8 MB.");
  const bitmap = await createImageBitmap(file);
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not process the image.");
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  bitmap.close();
  return canvas.toDataURL("image/png");
}

function LogoPicker({ value, onChange }: { value: string | null; onChange: (next: string | null) => void }) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div className="space-y-2">
      <Label>Project logo</Label>
      <div className="flex items-center gap-3">
        <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-muted/40">
          {value ? (
            <img src={value} alt="Project logo preview" width={64} height={64} className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-5 text-muted-foreground" />
          )}
        </div>
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
              {value ? "Replace logo" : "Upload logo"}
            </Button>
            {value && (
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
                <Trash2 /> Remove
              </Button>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Square PNG or JPEG, cropped and resized to 256px in your browser. It appears in the project header, cards
            and the center of the QR join code.
          </p>
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setError(null);
          try {
            onChange(await toLogoDataUrl(file));
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not read that image.");
          }
        }}
      />
    </div>
  );
}

export function ProjectForm({
  mode = "create",
  project,
  defaultTimezone,
}: {
  mode?: "create" | "edit";
  project?: Project;
  defaultTimezone: string;
}) {
  const router = useRouter();
  const { currency: viewerCurrency } = useCurrency();
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [formCode, setFormCode] = React.useState<string | undefined>();
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [aiOpen, setAiOpen] = React.useState(false);
  const [aiPrompt, setAiPrompt] = React.useState("");
  const [aiBusy, setAiBusy] = React.useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const inNinety = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);

  const [state, setState] = React.useState<FormState>({
    title: project?.title ?? "",
    description: project?.description ?? "",
    scope: project?.scope ?? "",
    category: project?.category ?? PROJECT_CATEGORIES[0],
    priority: project?.priority ?? "medium",
    visibility: project?.visibility ?? "private",
    startDate: toDateInput(project?.startDate) || today,
    endDate: toDateInput(project?.endDate) || inNinety,
    startTime: toTimeInput(project?.startDate) || "00:00",
    endTime: toTimeInput(project?.endDate) || "23:59",
    timezone: project?.timezone ?? defaultTimezone,
    budget: project?.budgetCents ? String(project.budgetCents / 100) : "",
    currency: project?.currency ?? viewerCurrency,
    accentColor: project?.accentColor ?? PROJECT_ACCENTS[0],
    logoDataUrl: project?.logoDataUrl ?? null,
    methodology: project?.methodology ?? "hybrid",
    level1: project?.hierarchyLabels.level1 ?? "Phase",
    level2: project?.hierarchyLabels.level2 ?? "Batch",
    parallelPhases: project?.allowParallelPhases ?? false,
    parallelBatches: project?.allowParallelBatches ?? false,
    objectives: project?.objectives ?? [],
    deliverables: project?.deliverables ?? [],
    successCriteria: project?.successCriteria ?? [],
    risks: project?.risks ?? [],
    tags: project?.tags ?? [],
    stakeholders: project?.stakeholders ?? [],
  });

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setState((prev) => ({ ...prev, [key]: value }));
  }

  async function draftOverview() {
    if (aiPrompt.trim().length < 10) {
      toast.error("Describe the project in a sentence first.");
      return;
    }
    setAiBusy(true);
    const result = await runAiAction("project_overview", {
      prompt: `${state.title ? `Title: ${state.title}. ` : ""}${aiPrompt.trim()}`,
    });
    setAiBusy(false);
    if (!result.ok || !result.data) {
      toast.error(result.ok ? "The assistant returned nothing." : result.error);
      return;
    }
    set("description", result.data.text.slice(0, 4000));
    setAiOpen(false);
    toast.success("Overview drafted — edit it before saving.");
  }

  function applyPreset(label: string) {
    const preset = HIERARCHY_PRESETS.find((p) => p.label === label);
    if (!preset) return;
    setState((prev) => ({ ...prev, level1: preset.level1, level2: preset.level2 }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    setFormCode(undefined);
    setFieldErrors({});

    const budgetValue = state.budget.trim() ? Number(state.budget) : null;
    if (budgetValue !== null && (!Number.isFinite(budgetValue) || budgetValue < 0)) {
      setSaving(false);
      setFormError("Budget must be a positive number or left empty.");
      return;
    }

    const payload = {
      title: state.title,
      description: state.description,
      scope: state.scope || undefined,
      objectives: state.objectives,
      deliverables: state.deliverables,
      successCriteria: state.successCriteria,
      risks: state.risks,
      tags: state.tags,
      stakeholders: state.stakeholders,
      startDate: state.startDate,
      endDate: state.endDate,
      startTime: state.startTime,
      endTime: state.endTime,
      category: state.category,
      priority: state.priority,
      visibility: state.visibility,
      timezone: state.timezone,
      budgetCents: budgetValue === null ? null : Math.round(budgetValue * 100),
      currency: state.currency.toUpperCase(),
      accentColor: state.accentColor,
      logoDataUrl: state.logoDataUrl,
      methodology: state.methodology,
      hierarchyLabels: { level1: state.level1, level2: state.level2 },
      allowParallelPhases: state.parallelPhases,
      allowParallelBatches: state.parallelBatches,
    };

    const result =
      mode === "create" ? await createProjectAction(payload) : await updateProjectAction(project!.id, payload);

    setSaving(false);
    if (!result.ok) {
      setFormError(result.error);
      setFormCode(result.code);
      setFieldErrors(result.fieldErrors ?? {});
      if (ctaForCode(result.code)) {
        notifyError("Couldn’t save the project", { description: result.error, cta: UPGRADE_CTA });
      } else {
        toast.error(result.error);
      }
      return;
    }
    toast.success(result.message ?? (mode === "create" ? "Project created." : "Project updated."));
    if (mode === "create" && result.data?.projectId) {
      router.push(`/app/projects/${result.data.projectId}`);
    } else {
      router.push(`/app/projects/${project!.id}`);
      router.refresh();
    }
  }

  const err = (key: string) => fieldErrors[key]?.[0];

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {formError && (
        <Alert variant="destructive">
          <TriangleAlert />
          <span className="flex-1">{formError}</span>
          {ctaForCode(formCode) && (
            <Button size="sm" asChild className="ml-auto self-center">
              <Link href="/app/billing">View plans</Link>
            </Button>
          )}
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Project basics</CardTitle>
          <CardDescription>New projects are created as drafts. Nothing is shared until you activate them.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Project title" required error={err("title")} className="sm:col-span-2">
            <Input
              value={state.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="e.g. Mobile app launch — Q1"
              maxLength={120}
              aria-invalid={Boolean(err("title"))}
            />
          </Field>
          <Field label="Description" required error={err("description")} className="sm:col-span-2">
            <Textarea
              value={state.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="What is this project, why does it matter, and what does done look like?"
              maxLength={4000}
              aria-invalid={Boolean(err("description"))}
            />
            <div className="mt-2 space-y-2">
              {!aiOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setAiPrompt(state.title ? `Project: ${state.title}. ` : "");
                    setAiOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[4px] border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Sparkles className="size-3.5" /> Draft with AI
                </button>
              ) : (
                <div className="space-y-2 rounded-[6px] border border-primary/30 bg-primary/[0.04] p-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    Describe the project in a sentence or two. The draft fills this field; you can edit everything.
                  </p>
                  <Textarea
                    value={aiPrompt}
                    onChange={(event) => setAiPrompt(event.target.value)}
                    rows={2}
                    maxLength={1500}
                    placeholder="e.g. A campus marketplace app where students buy and sell textbooks safely"
                  />
                  <div className="flex justify-end gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => setAiOpen(false)} disabled={aiBusy}>
                      Cancel
                    </Button>
                    <Button type="button" size="sm" onClick={draftOverview} loading={aiBusy} disabled={aiBusy}>
                      <Sparkles /> Write overview
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Field>
          <Field label="Category" error={err("category")}>
            <Select value={state.category} onValueChange={(v) => set("category", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROJECT_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Priority" error={err("priority")}>
            <Select value={state.priority} onValueChange={(v) => set("priority", v as FormState["priority"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRIORITIES.map((p) => (
                  <SelectItem key={p} value={p}>
                    {PRIORITY_META[p].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Visibility" hint="Private: members only. Public: visible profile item." error={err("visibility")}>
            <Select value={state.visibility} onValueChange={(v) => set("visibility", v as FormState["visibility"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="private">Private</SelectItem>
                <SelectItem value="members">Members</SelectItem>
                <SelectItem value="public">Public</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Timezone" error={err("timezone")}>
            <Input value={state.timezone} onChange={(e) => set("timezone", e.target.value)} placeholder="UTC" />
          </Field>
          <Field label="Scope" hint="Optional summary of what is in and out of scope." error={err("scope")} className="sm:col-span-2">
            <Textarea value={state.scope} onChange={(e) => set("scope", e.target.value)} maxLength={4000} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Identity & workflow</CardTitle>
          <CardDescription>
            The logo and accent brand this project across the header, console cards and QR join code. The
            methodology sets the planning defaults — you can switch it later and PaceUp adapts the workflow.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <LogoPicker value={state.logoDataUrl} onChange={(v) => set("logoDataUrl", v)} />
            <div className="space-y-1.5">
              <Label>Project accent</Label>
              <div className="flex flex-wrap gap-1.5">
                {PROJECT_ACCENTS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => set("accentColor", color)}
                    className={`size-7 rounded-[4px] border-2 ${state.accentColor === color ? "border-foreground" : "border-transparent"}`}
                    style={{ backgroundColor: color }}
                    aria-label={`Use ${color}`}
                    aria-pressed={state.accentColor === color}
                  />
                ))}
              </div>
            </div>
          </div>
          <div>
            <Label>Methodology</Label>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {METHODOLOGIES.map((method) => {
                const active = state.methodology === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => set("methodology", method.id)}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      active ? "border-primary bg-primary/[0.06] ring-1 ring-primary/30" : "border-border hover:border-primary/40"
                    }`}
                    aria-pressed={active}
                  >
                    <span className="block text-[13px] font-semibold">{method.name}</span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">{method.tagline}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Schedule & budget</CardTitle>
          <CardDescription>
            Dates are enforced: phases must stay inside the project window, batches inside phases, tasks inside batches.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" required error={err("startDate") || err("startTime")}>
            <div className="flex gap-1.5">
              <Input type="date" value={state.startDate} onChange={(e) => set("startDate", e.target.value)} />
              <Input type="time" value={state.startTime} onChange={(e) => set("startTime", e.target.value)} className="w-28" />
            </div>
          </Field>
          <Field label="Ends" required error={err("endDate") || err("endTime")}>
            <div className="flex gap-1.5">
              <Input type="date" value={state.endDate} min={state.startDate} onChange={(e) => set("endDate", e.target.value)} />
              <Input type="time" value={state.endTime} onChange={(e) => set("endTime", e.target.value)} className="w-28" />
            </div>
          </Field>
          <p className="sm:col-span-2 text-[11px] text-muted-foreground">
            Project duration:{" "}
            <span className="font-medium text-foreground">
              {new Date(`${state.endDate}T${state.endTime}:00`).getTime() - new Date(`${state.startDate}T${state.startTime}:00`).getTime() > 0
                ? formatDuration(
                    new Date(`${state.endDate}T${state.endTime}:00`).getTime() -
                      new Date(`${state.startDate}T${state.startTime}:00`).getTime()
                  )
                : "set an end after the start"}
            </span>
          </p>
          <Field label="Budget" hint="Optional. Stored in cents; used for reporting only." error={err("budgetCents")}>            <div className="flex gap-2">
              <Input
                type="number"
                min={0}
                step="0.01"
                value={state.budget}
                onChange={(e) => set("budget", e.target.value)}
                placeholder="0.00"
              />
              <Input
                value={state.currency}
                onChange={(e) => set("currency", e.target.value.toUpperCase().slice(0, 3))}
                className="w-24"
                aria-label="Currency code"
              />
            </div>
          </Field>
          <div className="space-y-1.5">
            <Label>Project color</Label>
            <div className="flex flex-wrap gap-1.5">
              {PROJECT_ACCENTS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => set("accentColor", color)}
                  className={`size-7 rounded-[4px] border-2 ${state.accentColor === color ? "border-foreground" : "border-transparent"}`}
                  style={{ backgroundColor: color }}
                  aria-label={`Use ${color}`}
                  aria-pressed={state.accentColor === color}
                />
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Work structure</CardTitle>
          <CardDescription>
            PaceUp always uses three levels: {state.level1 || "Level 1"} → {state.level2 || "Level 2"} → Task. You can
            rename the first two; the third level is always a Task.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Preset structure">
              <Select onValueChange={applyPreset}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a preset" />
                </SelectTrigger>
                <SelectContent>
                  {HIERARCHY_PRESETS.map((preset) => (
                    <SelectItem key={preset.label} value={preset.label}>
                      {preset.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label={`Level 1 name`} error={err("hierarchyLabels.level1")}>
                <Input value={state.level1} onChange={(e) => set("level1", e.target.value)} maxLength={24} />
              </Field>
              <Field label={`Level 2 name`} error={err("hierarchyLabels.level2")}>
                <Input value={state.level2} onChange={(e) => set("level2", e.target.value)} maxLength={24} />
              </Field>
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded-[4px] border border-border bg-muted/30 p-3 sm:flex-row sm:gap-8">
            <label className="flex items-center justify-between gap-3 text-[13px] sm:flex-1">
              <span>
                Allow parallel {state.level1.toLowerCase()}s
                <span className="block text-[11px] text-muted-foreground">Otherwise date overlaps are rejected.</span>
              </span>
              <Switch checked={state.parallelPhases} onCheckedChange={(v) => set("parallelPhases", v)} />
            </label>
            <label className="flex items-center justify-between gap-3 text-[13px] sm:flex-1">
              <span>
                Allow parallel {state.level2.toLowerCase()}s
                <span className="block text-[11px] text-muted-foreground">Within the same {state.level1.toLowerCase()}.</span>
              </span>
              <Switch checked={state.parallelBatches} onCheckedChange={(v) => set("parallelBatches", v)} />
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Objectives & outcomes</CardTitle>
          <CardDescription>These feed reporting, AI assistance and your portfolio.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <ChipList
            label="Objectives"
            values={state.objectives}
            onChange={(v) => set("objectives", v)}
            placeholder="e.g. Launch to 3 countries"
            error={err("objectives")}
          />
          <ChipList
            label="Deliverables"
            values={state.deliverables}
            onChange={(v) => set("deliverables", v)}
            placeholder="e.g. iOS app in App Store"
            error={err("deliverables")}
          />
          <ChipList
            label="Success criteria"
            values={state.successCriteria}
            onChange={(v) => set("successCriteria", v)}
            placeholder="e.g. 10k installs in month one"
            error={err("successCriteria")}
          />
          <ChipList
            label="Risks"
            values={state.risks}
            onChange={(v) => set("risks", v)}
            placeholder="e.g. Store review delays"
            error={err("risks")}
          />
          <ChipList
            label="Stakeholders"
            values={state.stakeholders}
            onChange={(v) => set("stakeholders", v)}
            placeholder="e.g. Marketing lead"
            error={err("stakeholders")}
          />
          <ChipList
            label="Tags"
            values={state.tags}
            onChange={(v) => set("tags", v)}
            placeholder="e.g. q1, mobile"
            error={err("tags")}
          />
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {mode === "create" ? "Create draft project" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

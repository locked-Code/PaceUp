"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import type { Project } from "@/lib/types";
import { PROJECT_ACCENTS } from "@/lib/accents";
import { HIERARCHY_PRESETS, PRIORITIES, PROJECT_CATEGORIES, PRIORITY_META } from "@/lib/constants";
import { toDateInput } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert, Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createProjectAction, updateProjectAction } from "@/server/actions/projects";

interface FormState {
  title: string;
  description: string;
  scope: string;
  category: string;
  priority: "low" | "medium" | "high" | "critical";
  visibility: "private" | "members" | "public";
  startDate: string;
  endDate: string;
  timezone: string;
  budget: string;
  currency: string;
  accentColor: string;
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
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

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
    timezone: project?.timezone ?? defaultTimezone,
    budget: project?.budgetCents ? String(project.budgetCents / 100) : "",
    currency: project?.currency ?? "USD",
    accentColor: project?.accentColor ?? PROJECT_ACCENTS[0],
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

  function applyPreset(label: string) {
    const preset = HIERARCHY_PRESETS.find((p) => p.label === label);
    if (!preset) return;
    setState((prev) => ({ ...prev, level1: preset.level1, level2: preset.level2 }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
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
      category: state.category,
      priority: state.priority,
      visibility: state.visibility,
      timezone: state.timezone,
      budgetCents: budgetValue === null ? null : Math.round(budgetValue * 100),
      currency: state.currency.toUpperCase(),
      accentColor: state.accentColor,
      hierarchyLabels: { level1: state.level1, level2: state.level2 },
      allowParallelPhases: state.parallelPhases,
      allowParallelBatches: state.parallelBatches,
    };

    const result =
      mode === "create" ? await createProjectAction(payload) : await updateProjectAction(project!.id, payload);

    setSaving(false);
    if (!result.ok) {
      setFormError(result.error);
      setFieldErrors(result.fieldErrors ?? {});
      toast.error(result.error);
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
      {formError && <Alert variant="destructive">{formError}</Alert>}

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
          <CardTitle>Schedule & budget</CardTitle>
          <CardDescription>
            Dates are enforced: phases must stay inside the project window, batches inside phases, tasks inside batches.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Start date" required error={err("startDate")}>
            <Input type="date" value={state.startDate} onChange={(e) => set("startDate", e.target.value)} />
          </Field>
          <Field label="End date" required error={err("endDate")}>
            <Input type="date" value={state.endDate} onChange={(e) => set("endDate", e.target.value)} />
          </Field>
          <Field label="Budget" hint="Optional. Stored in cents; used for reporting only." error={err("budgetCents")}>
            <div className="flex gap-2">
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

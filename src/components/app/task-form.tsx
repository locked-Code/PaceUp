"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import type { Batch, Phase, Task } from "@/lib/types";
import type { ProjectBundle } from "@/server/services/projects";
import { PRIORITIES, PRIORITY_META } from "@/lib/constants";
import { formatDuration, toDateInput, toTimeInput } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createTaskAction, updateTaskAction } from "@/server/actions/projects";

interface ChecklistDraft {
  id: string;
  text: string;
  done: boolean;
}

function newChecklistId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `item-${Math.random().toString(36).slice(2)}`;
}

export function TaskForm({
  project,
  phases,
  batches,
  tasks,
  members,
  initial,
  defaultPhaseId,
  defaultBatchId,
  onSaved,
}: {
  project: ProjectBundle["project"];
  phases: Phase[];
  batches: Batch[];
  tasks: Task[];
  members: ProjectBundle["members"];
  initial?: Task | null;
  defaultPhaseId?: string;
  defaultBatchId?: string;
  onSaved: (taskId: string) => void;
}) {
  const router = useRouter();
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  const activeMembers = members.filter((m) => m.status === "active" && m.user);
  const firstBatch = batches[0];
  const [phaseId, setPhaseId] = React.useState(initial?.phaseId ?? defaultPhaseId ?? phases[0]?.id ?? "");
  const [batchId, setBatchId] = React.useState(initial?.batchId ?? defaultBatchId ?? firstBatch?.id ?? "");
  const [title, setTitle] = React.useState(initial?.title ?? "");
  const [description, setDescription] = React.useState(initial?.description ?? "");
  const [priority, setPriority] = React.useState<Task["priority"]>(initial?.priority ?? "medium");
  const [startDate, setStartDate] = React.useState(toDateInput(initial?.startDate) || new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = React.useState(
    toDateInput(initial?.dueDate) || new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)
  );
  const [startTime, setStartTime] = React.useState(toTimeInput(initial?.startDate) || "09:00");
  const [dueTime, setDueTime] = React.useState(toTimeInput(initial?.dueDate) || "17:00");
  const [estimate, setEstimate] = React.useState(initial?.estimateHours ? String(initial.estimateHours) : "");
  const [assigneeIds, setAssigneeIds] = React.useState<string[]>(initial?.assigneeIds ?? []);
  const [dependencies, setDependencies] = React.useState<string[]>(initial?.dependencies ?? []);
  const [criteria, setCriteria] = React.useState<string[]>(initial?.acceptanceCriteria ?? []);
  const [criteriaDraft, setCriteriaDraft] = React.useState("");
  const [parallel, setParallel] = React.useState(Boolean(initial?.parallel));
  const [checklist, setChecklist] = React.useState<ChecklistDraft[]>(
    (initial?.checklist ?? []).map((c) => ({ id: c.id, text: c.text, done: c.done }))
  );
  const [checklistDraft, setChecklistDraft] = React.useState("");

  const phaseBatches = batches.filter((b) => b.phaseId === phaseId);
  const selectedBatch = batches.find((b) => b.id === batchId);

  React.useEffect(() => {
    if (phaseBatches.length && !phaseBatches.some((b) => b.id === batchId)) {
      setBatchId(phaseBatches[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseId]);

  function toggleAssignee(id: string) {
    setAssigneeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    setFieldErrors({});

    const payload = {
      phaseId,
      batchId,
      title,
      description,
      acceptanceCriteria: criteria,
      priority,
      startDate,
      dueDate,
      startTime,
      dueTime,
      estimateHours: estimate.trim() ? Number(estimate) : null,
      dependencies,
      assigneeIds,
      checklist,
      attachmentIds: initial?.attachmentIds ?? [],
      parallel,
    };

    const result = initial
      ? await updateTaskAction(project.id, initial.id, payload)
      : await createTaskAction(project.id, payload);

    setSaving(false);
    if (!result.ok) {
      setFormError(result.error);
      setFieldErrors(result.fieldErrors ?? {});
      return;
    }
    const conflicts = result.data && "conflicts" in result.data ? result.data.conflicts : [];
    toast.success(result.message ?? "Task saved.");
    if (conflicts?.length) {
      toast.warning("Scheduling conflict: a shared assignee already has overlapping work. Review the calendar.", {
        description: conflicts.slice(0, 3).map((c) => `${c.name}: ${c.taskTitle}`).join(" · "),
      });
    }
    router.refresh();
    if (result.data && "taskId" in result.data && typeof result.data.taskId === "string" && result.data.taskId) {
      onSaved(result.data.taskId);
    } else if (initial) {
      onSaved(initial.id);
    }
  }

  const err = (key: string) => fieldErrors[key]?.[0];

  return (
    <form onSubmit={submit} className="space-y-3.5" noValidate>
      {formError && <p className="text-xs text-destructive">{formError}</p>}
      <Field label="Task title" required error={err("title")}>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} aria-invalid={Boolean(err("title"))} />
      </Field>
      <Field label="Description" error={err("description")}>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={10000} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={project.hierarchyLabels.level1} required error={err("phaseId")}>
          <Select value={phaseId} onValueChange={setPhaseId}>
            <SelectTrigger>
              <SelectValue placeholder="Choose" />
            </SelectTrigger>
            <SelectContent>
              {phases.map((phase) => (
                <SelectItem key={phase.id} value={phase.id}>
                  {phase.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={project.hierarchyLabels.level2} required error={err("batchId")}>
          <Select value={batchId} onValueChange={setBatchId} disabled={phaseBatches.length === 0}>
            <SelectTrigger>
              <SelectValue placeholder="Choose" />
            </SelectTrigger>
            <SelectContent>
              {phaseBatches.map((batch) => (
                <SelectItem key={batch.id} value={batch.id}>
                  {batch.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Starts" required error={err("startDate") || err("startTime")}>
          <div className="flex gap-1.5">
            <Input type="date" value={startDate} min={toDateInput(selectedBatch?.startDate)} max={toDateInput(selectedBatch?.endDate)} onChange={(e) => setStartDate(e.target.value)} />
            <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-28" />
          </div>
        </Field>
        <Field label="Due" required error={err("dueDate") || err("dueTime")}>
          <div className="flex gap-1.5">
            <Input type="date" value={dueDate} min={startDate || toDateInput(selectedBatch?.startDate)} max={toDateInput(selectedBatch?.endDate)} onChange={(e) => setDueDate(e.target.value)} />
            <Input type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} className="w-28" />
          </div>
        </Field>
        <Field label="Priority" error={err("priority")}>
          <Select value={priority} onValueChange={(v) => setPriority(v as Task["priority"])}>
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
        <Field label="Estimate (hours)" error={err("estimateHours")}>
          <Input type="number" min={0} step="0.5" value={estimate} onChange={(e) => setEstimate(e.target.value)} placeholder="Optional" />
        </Field>
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border bg-muted/40 px-2.5 py-2 text-[11px]">
          <span className="text-muted-foreground">
            {selectedBatch
              ? `${project.hierarchyLabels.level2} window: ${toDateInput(selectedBatch.startDate)} ${toTimeInput(selectedBatch.startDate)} → ${toDateInput(selectedBatch.endDate)} ${toTimeInput(selectedBatch.endDate)}`
              : "Choose a batch to see its window."}
          </span>
          <span className="font-medium">
            Duration:{" "}
            {new Date(`${dueDate}T${dueTime}:00`).getTime() - new Date(`${startDate}T${startTime}:00`).getTime() > 0
              ? formatDuration(new Date(`${dueDate}T${dueTime}:00`).getTime() - new Date(`${startDate}T${startTime}:00`).getTime())
              : "—"}
          </span>
        </div>
        <label className="flex items-start gap-2 rounded-[4px] border border-border p-2.5 text-[12px]">
          <Checkbox checked={parallel} onCheckedChange={(checked) => setParallel(Boolean(checked))} />
          <span>
            <span className="font-medium">Parallel task</span>
            <span className="block text-[11px] text-muted-foreground">
              Allow this task to overlap other work assigned to the same people without a clash warning.
            </span>
          </span>
        </label>
      </div>

      <div className="space-y-1.5">
        <Label>
          Assignees <span className="text-destructive">*</span>{" "}
          <span className="font-normal text-muted-foreground">({assigneeIds.length}/20)</span>
        </Label>
        <div className="max-h-36 space-y-1 overflow-y-auto rounded-[4px] border border-border p-2">
          {activeMembers.length === 0 && <p className="text-[11px] text-muted-foreground">Invite members first.</p>}
          {activeMembers.map((member) => (
            <label key={member.userId} className="flex items-center gap-2 text-[12px]">
              <Checkbox
                checked={assigneeIds.includes(member.userId)}
                onCheckedChange={() => toggleAssignee(member.userId)}
                disabled={!assigneeIds.includes(member.userId) && assigneeIds.length >= 20}
              />
              <span className="truncate">{member.user!.name}</span>
              <span className="ml-auto text-[10px] text-muted-foreground">{member.role}</span>
            </label>
          ))}
        </div>
        {err("assigneeIds") && <p className="text-xs text-destructive">{err("assigneeIds")}</p>}
      </div>

      <div className="space-y-1.5">
        <Label>Acceptance criteria</Label>
        <div className="flex gap-2">
          <Input
            value={criteriaDraft}
            onChange={(e) => setCriteriaDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (criteriaDraft.trim()) {
                  setCriteria([...criteria, criteriaDraft.trim()]);
                  setCriteriaDraft("");
                }
              }
            }}
            placeholder="What must be true for this task to be accepted?"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => {
              if (criteriaDraft.trim()) {
                setCriteria([...criteria, criteriaDraft.trim()]);
                setCriteriaDraft("");
              }
            }}
            aria-label="Add acceptance criterion"
          >
            <Plus />
          </Button>
        </div>
        {criteria.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {criteria.map((item, index) => (
              <li key={`${item}-${index}`} className="inline-flex items-center gap-1 rounded-[3px] border border-border bg-muted/60 px-1.5 py-0.5 text-[11px]">
                <span className="max-w-[240px] truncate">{item}</span>
                <button type="button" onClick={() => setCriteria(criteria.filter((_, i) => i !== index))} aria-label="Remove">
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-1.5">
        <Label>Checklist</Label>
        <div className="flex gap-2">
          <Input
            value={checklistDraft}
            onChange={(e) => setChecklistDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (checklistDraft.trim()) {
                  setChecklist([...checklist, { id: newChecklistId(), text: checklistDraft.trim(), done: false }]);
                  setChecklistDraft("");
                }
              }
            }}
            placeholder="Break the task into steps"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Add checklist item"
            onClick={() => {
              if (checklistDraft.trim()) {
                setChecklist([...checklist, { id: newChecklistId(), text: checklistDraft.trim(), done: false }]);
                setChecklistDraft("");
              }
            }}
          >
            <Plus />
          </Button>
        </div>
        {checklist.length > 0 && (
          <ul className="space-y-1 rounded-[4px] border border-border p-2">
            {checklist.map((item) => (
              <li key={item.id} className="flex items-center gap-2 text-[12px]">
                <Checkbox
                  checked={item.done}
                  onCheckedChange={(checked) =>
                    setChecklist(checklist.map((c) => (c.id === item.id ? { ...c, done: Boolean(checked) } : c)))
                  }
                />
                <span className="flex-1">{item.text}</span>
                <button
                  type="button"
                  onClick={() => setChecklist(checklist.filter((c) => c.id !== item.id))}
                  className="text-muted-foreground hover:text-destructive"
                  aria-label="Remove item"
                >
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {tasks.length > 0 && (
        <div className="space-y-1.5">
          <Label>Depends on</Label>
          <div className="max-h-28 space-y-1 overflow-y-auto rounded-[4px] border border-border p-2">
            {tasks
              .filter((t) => t.id !== initial?.id)
              .slice(0, 40)
              .map((t) => (
                <label key={t.id} className="flex items-center gap-2 text-[12px]">
                  <Checkbox
                    checked={dependencies.includes(t.id)}
                    onCheckedChange={(checked) =>
                      setDependencies((prev) => (checked ? [...prev, t.id] : prev.filter((id) => id !== t.id)))
                    }
                  />
                  <span className="truncate">{t.title}</span>
                </label>
              ))}
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Button type="submit" loading={saving} disabled={!phaseId || !batchId}>
          {initial ? "Save task" : "Create task"}
        </Button>
      </div>
    </form>
  );
}

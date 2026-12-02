"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Batch, Phase, Project, ProjectMember } from "@/lib/types";
import { PRIORITIES, PRIORITY_META } from "@/lib/constants";
import { formatDuration, toDateInput, toTimeInput } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  createBatchAction,
  createPhaseAction,
  updateBatchAction,
  updatePhaseAction,
} from "@/server/actions/projects";

type Kind = "phase" | "batch";

export function StructureDialog({
  open,
  onOpenChange,
  kind,
  project,
  parentPhase,
  item,
  siblings,
  members,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: Kind;
  project: Project;
  parentPhase?: Phase | null;
  item?: Phase | Batch | null;
  siblings: (Phase | Batch)[];
  members: (ProjectMember & { user: { id: string; name: string } | null })[];
}) {
  const router = useRouter();
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  const windowSource = kind === "batch" ? (parentPhase ?? null) : project;
  const windowStart = windowSource?.startDate ?? project.startDate;
  const windowEnd = windowSource?.endDate ?? project.endDate;
  const fallbackStart = toDateInput(windowStart);
  const fallbackEnd = toDateInput(windowEnd);

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [startDate, setStartDate] = React.useState(fallbackStart);
  const [endDate, setEndDate] = React.useState(fallbackEnd);
  const [startTime, setStartTime] = React.useState(toTimeInput(windowStart));
  const [endTime, setEndTime] = React.useState(toTimeInput(windowEnd));
  const [status, setStatus] = React.useState<"not_started" | "in_progress" | "completed" | "on_hold" | "cancelled">("not_started");
  const [priority, setPriority] = React.useState<"low" | "medium" | "high" | "critical">("medium");
  const [responsibleId, setResponsibleId] = React.useState<string>("");
  const [dependencies, setDependencies] = React.useState<string[]>([]);
  const [parallel, setParallel] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setFormError(null);
    setFieldErrors({});
    if (item) {
      setTitle(item.title);
      setDescription(item.description ?? "");
      setStartDate(toDateInput(item.startDate));
      setEndDate(toDateInput(item.endDate));
      setStartTime(toTimeInput(item.startDate));
      setEndTime(toTimeInput(item.endDate));
      setStatus(item.status);
      setPriority(item.priority);
      setResponsibleId(item.responsibleId ?? "");
      setDependencies(item.dependencies ?? []);
      setParallel(Boolean(item.parallel));
    } else {
      setTitle("");
      setDescription("");
      setStartDate(fallbackStart);
      setEndDate(fallbackEnd);
      setStartTime(toTimeInput(windowStart));
      setEndTime(toTimeInput(windowEnd));
      setStatus("not_started");
      setPriority("medium");
      setResponsibleId("");
      setDependencies([]);
      setParallel(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id]);

  const label = kind === "phase" ? project.hierarchyLabels.level1 : project.hierarchyLabels.level2;
  const durationMs =
    new Date(`${endDate}T${endTime}:00`).getTime() - new Date(`${startDate}T${startTime}:00`).getTime();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    setFieldErrors({});

    const payload = {
      title,
      description: description || undefined,
      startDate,
      endDate,
      startTime,
      endTime,
      status,
      priority,
      responsibleId: responsibleId || null,
      dependencies,
      resources: item?.resources ?? [],
      links: item?.links ?? [],
      phaseId: kind === "batch" ? parentPhase?.id : undefined,
      parallel,
    };

    let result;
    if (kind === "phase") {
      result = item ? await updatePhaseAction(project.id, item.id, payload) : await createPhaseAction(project.id, payload);
    } else {
      if (!parentPhase) {
        setSaving(false);
        setFormError("Choose a parent first.");
        return;
      }
      result = item
        ? await updateBatchAction(project.id, item.id, payload)
        : await createBatchAction(project.id, payload);
    }

    setSaving(false);
    if (!result.ok) {
      setFormError(result.error);
      setFieldErrors(result.fieldErrors ?? {});
      return;
    }
    toast.success(result.message ?? `${label} saved.`);
    onOpenChange(false);
    router.refresh();
  }

  const err = (key: string) => fieldErrors[key]?.[0];
  const activeMembers = members.filter((m) => m.status === "active" && m.user);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {item ? `Edit ${label.toLowerCase()}` : `New ${label.toLowerCase()}`}
          </DialogTitle>
          <DialogDescription>
            {kind === "batch" && parentPhase
              ? `Inside “${parentPhase.title}”. Dates must stay within the parent window.`
              : `Dates must stay within the project window (${toDateInput(project.startDate)} → ${toDateInput(project.endDate)}).`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3.5" noValidate>
          {formError && <p className="text-xs text-destructive">{formError}</p>}
          <Field label={`${label} title`} required error={err("title")}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} aria-invalid={Boolean(err("title"))} />
          </Field>
          <Field label="Description" error={err("description")}>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Starts" required error={err("startDate") || err("startTime")}>
              <div className="flex gap-1.5">
                <Input
                  type="date"
                  value={startDate}
                  min={fallbackStart}
                  max={fallbackEnd}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-28" />
              </div>
            </Field>
            <Field label="Ends" required error={err("endDate") || err("endTime")}>
              <div className="flex gap-1.5">
                <Input
                  type="date"
                  value={endDate}
                  min={startDate || fallbackStart}
                  max={fallbackEnd}
                  onChange={(e) => setEndDate(e.target.value)}
                />
                <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-28" />
              </div>
            </Field>
            <Field label="Status" error={err("status")}>
              <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="not_started">Not started</SelectItem>
                  <SelectItem value="in_progress">In progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="on_hold">On hold</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Priority" error={err("priority")}>
              <Select value={priority} onValueChange={(v) => setPriority(v as typeof priority)}>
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
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border bg-muted/40 px-2.5 py-2 text-[11px]">
            <span className="text-muted-foreground">
              Window: {fallbackStart} {toTimeInput(windowStart)} → {fallbackEnd} {toTimeInput(windowEnd)}
            </span>
            <span className="font-medium">Duration: {durationMs > 0 ? formatDuration(durationMs) : "—"}</span>
          </div>
          <label className="flex items-start gap-2 rounded-[4px] border border-border p-2.5 text-[12px]">
            <Checkbox checked={parallel} onCheckedChange={(checked) => setParallel(Boolean(checked))} />
            <span>
              <span className="font-medium">Can run in parallel</span>
              <span className="block text-[11px] text-muted-foreground">
                Allow this {label.toLowerCase()} to overlap its siblings instead of blocking the shared calendar.
              </span>
            </span>
          </label>
          <Field label="Responsible" error={err("responsibleId")}>
            <Select value={responsibleId || "none"} onValueChange={(v) => setResponsibleId(v === "none" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Unassigned" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned</SelectItem>
                {activeMembers.map((m) => (
                  <SelectItem key={m.userId} value={m.userId}>
                    {m.user!.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {siblings.filter((s) => s.id !== item?.id).length > 0 && (
            <div className="space-y-1.5">
              <Label>Depends on</Label>
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-[4px] border border-border p-2">
                {siblings
                  .filter((s) => s.id !== item?.id)
                  .map((sibling) => (
                    <label key={sibling.id} className="flex items-center gap-2 text-[12px]">
                      <Checkbox
                        checked={dependencies.includes(sibling.id)}
                        onCheckedChange={(checked) =>
                          setDependencies((prev) =>
                            checked ? [...prev, sibling.id] : prev.filter((id) => id !== sibling.id)
                          )
                        }
                      />
                      {sibling.title}
                    </label>
                  ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Dependencies are advisory links within this project; they are validated to belong to the project.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {item ? "Save changes" : `Create ${label.toLowerCase()}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

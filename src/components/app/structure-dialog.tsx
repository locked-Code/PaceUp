"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Batch, Phase, Project, ProjectMember } from "@/lib/types";
import { PRIORITIES, PRIORITY_META } from "@/lib/constants";
import { toDateInput } from "@/lib/utils";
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

  const fallbackStart = toDateInput(parentPhase?.startDate ?? project.startDate);
  const fallbackEnd = toDateInput(parentPhase?.endDate ?? project.endDate);

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [startDate, setStartDate] = React.useState(fallbackStart);
  const [endDate, setEndDate] = React.useState(fallbackEnd);
  const [status, setStatus] = React.useState<"not_started" | "in_progress" | "completed" | "on_hold" | "cancelled">("not_started");
  const [priority, setPriority] = React.useState<"low" | "medium" | "high" | "critical">("medium");
  const [responsibleId, setResponsibleId] = React.useState<string>("");
  const [dependencies, setDependencies] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!open) return;
    setFormError(null);
    setFieldErrors({});
    if (item) {
      setTitle(item.title);
      setDescription(item.description ?? "");
      setStartDate(toDateInput(item.startDate));
      setEndDate(toDateInput(item.endDate));
      setStatus(item.status);
      setPriority(item.priority);
      setResponsibleId(item.responsibleId ?? "");
      setDependencies(item.dependencies ?? []);
    } else {
      setTitle("");
      setDescription("");
      setStartDate(fallbackStart);
      setEndDate(fallbackEnd);
      setStatus("not_started");
      setPriority("medium");
      setResponsibleId("");
      setDependencies([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id]);

  const label = kind === "phase" ? project.hierarchyLabels.level1 : project.hierarchyLabels.level2;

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
      status,
      priority,
      responsibleId: responsibleId || null,
      dependencies,
      resources: item?.resources ?? [],
      links: item?.links ?? [],
      phaseId: kind === "batch" ? parentPhase?.id : undefined,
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
            <Field label="Start date" required error={err("startDate")}>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
            <Field label="End date" required error={err("endDate")}>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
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

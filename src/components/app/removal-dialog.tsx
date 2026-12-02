"use client";

import * as React from "react";
import { UserMinus } from "lucide-react";
import { REMOVAL_REASONS } from "@/lib/removal";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/input";

export function RemovalDialog({
  open,
  onOpenChange,
  title,
  description,
  actionLabel,
  busy,
  destructive = true,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  actionLabel: string;
  busy?: boolean;
  destructive?: boolean;
  onConfirm: (reasons: string[], note: string) => void;
}) {
  const [reasons, setReasons] = React.useState<string[]>([]);
  const [note, setNote] = React.useState("");

  React.useEffect(() => {
    if (!open) {
      setReasons([]);
      setNote("");
    }
  }, [open]);

  const valid = reasons.length > 0 && note.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Reasons (select at least one)" required>
            <div className="grid max-h-52 gap-1.5 overflow-y-auto rounded-[4px] border border-border p-2">
              {REMOVAL_REASONS.map((reason) => (
                <label key={reason.id} className="flex items-center gap-2 text-[12px]">
                  <input
                    type="checkbox"
                    checked={reasons.includes(reason.id)}
                    onChange={(event) =>
                      setReasons((prev) =>
                        event.target.checked ? [...prev, reason.id] : prev.filter((id) => id !== reason.id)
                      )
                    }
                    className="accent-[var(--primary)]"
                  />
                  {reason.label}
                </label>
              ))}
            </div>
          </Field>
          <Field label="Explanation (required, shown to the member)" required>
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="What happened, and what happens next."
            />
          </Field>
          <p className="text-[10px] text-muted-foreground">
            The reason is kept on the member's record and portfolio. AI never makes this decision.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            onClick={() => onConfirm(reasons, note.trim())}
            loading={busy}
            disabled={!valid}
          >
            <UserMinus /> {actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
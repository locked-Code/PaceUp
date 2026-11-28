"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/input";
import { submitAppealAction } from "@/server/actions/members";

export function AppealForm({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [message, setMessage] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await submitAppealAction(projectId, message);
    setSaving(false);
    if (result.ok) {
      toast.success(result.message ?? "Appeal submitted.");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field
        label="Your appeal"
        hint="Explain why your membership should be restored. A project manager or the owner will review it; AI never decides."
      >
        <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={1000} />
      </Field>
      <Button type="submit" loading={saving} disabled={message.trim().length < 10}>
        Submit appeal
      </Button>
    </form>
  );
}

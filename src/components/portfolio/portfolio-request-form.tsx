"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { requestPortfolioAccessAction } from "@/server/actions/portfolio";

export function PortfolioRequestForm({ token, locked }: { token: string; locked: boolean }) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);

  if (locked) {
    return (
      <p className="text-[12px] text-muted-foreground">
        This portfolio requires a PaceUp account. Sign in with the account the owner invited to view it.
      </p>
    );
  }

  if (done) {
    return <p className="text-[13px]">Request sent. You’ll be notified when the owner responds.</p>;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await requestPortfolioAccessAction(token, { name, email, message });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setDone(true);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Your name" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        </Field>
        <Field label="Email" required>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} />
        </Field>
      </div>
      <Field label="Why do you want access?" required>
        <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={1000} />
      </Field>
      <Button type="submit" loading={busy} disabled={!name.trim() || !email.trim() || message.trim().length < 10}>
        Request access
      </Button>
    </form>
  );
}

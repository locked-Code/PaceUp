"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { redeemAssistantCodeAction } from "@/server/actions/admin-console";

export function AssistantRedeemForm({ initialCode = "" }: { initialCode?: string }) {
  const router = useRouter();
  const [code, setCode] = React.useState(initialCode.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8));
  const [busy, setBusy] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await redeemAssistantCodeAction(code);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Assistant access activated.");
    router.push("/app/admin");
    router.refresh();
  }

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-4" /> Redeem an assistant invitation
        </CardTitle>
        <CardDescription>
          Enter the 8-character code the super admin gave you. The invitation must be for this account&apos;s email.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <Input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
            placeholder="ABCD2345"
            maxLength={8}
            autoComplete="off"
            className="text-center font-mono text-[22px] tracking-[0.35em]"
            aria-label="Assistant invitation code"
          />
          <Button type="submit" className="w-full" disabled={code.length !== 8} loading={busy}>
            Activate assistant access
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ClipboardCopy, Ticket } from "lucide-react";
import { toast } from "sonner";
import type { TesterInviteView } from "@/server/services/testers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/utils";
import { generateTesterCodesAction, revokeTesterCodeAction } from "@/server/actions/admin";

export function TesterInvites({ invites }: { invites: TesterInviteView[] }) {
  const router = useRouter();
  const [emailHint, setEmailHint] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [created, setCreated] = React.useState<{ id: string; code: string }[]>([]);

  async function generate() {
    setBusy("generate");
    const result = await generateTesterCodesAction({ count: 3, emailHint: emailHint || null });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setCreated(result.data?.codes ?? []);
    setEmailHint("");
    toast.success("Three tester codes created. Copy them now.");
    router.refresh();
  }

  async function revoke(id: string) {
    setBusy(`revoke-${id}`);
    const result = await revokeTesterCodeAction(id);
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("Tester code revoked.");
      router.refresh();
    }
  }

  async function copyAll() {
    const text = created.map((entry) => entry.code).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Codes copied.");
    } catch {
      toast.error("Clipboard unavailable — copy each code manually.");
    }
  }

  const available = invites.filter((invite) => invite.status === "available").length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[13px]">
          <Ticket className="size-4" /> Launch testers
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-[12px] text-muted-foreground">
          Issue up to five one-time codes. A new account that enters a code gets 7 days of tester access that allows a 3rd
          project creation, then moves to the Free plan (2 projects, 20 MB). Tester accounts are real accounts — no fake
          payments or analytics are created.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1 space-y-1">
            <label htmlFor="tester-email-hint" className="text-[11px] font-medium">
              Who is it for? (optional)
            </label>
            <Input
              id="tester-email-hint"
              value={emailHint}
              onChange={(event) => setEmailHint(event.target.value)}
              placeholder="qa@example.com or “Tester 1”"
              maxLength={120}
            />
          </div>
          <Button size="sm" onClick={generate} loading={busy === "generate"}>
            Generate 3 codes
          </Button>
        </div>

        {created.length > 0 && (
          <div className="rounded-[4px] border border-border bg-muted/30 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium">Copy these now — they are shown once.</p>
              <Button size="sm" variant="outline" onClick={copyAll}>
                <ClipboardCopy /> Copy all
              </Button>
            </div>
            <ul className="mt-2 space-y-1 font-mono text-[12px]">
              {created.map((entry) => (
                <li key={entry.id}>{entry.code}</li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-[11px] text-muted-foreground">
          {available} of 5 codes available. Used codes show which account redeemed them.
        </p>
        {invites.length === 0 ? (
          <p className="text-[12px] text-muted-foreground">No tester codes issued yet.</p>
        ) : (
          <ul className="space-y-2">
            {invites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center gap-2 rounded-[4px] border border-border px-3 py-2">
                <span className="font-mono text-[12px]">…{invite.codePreview}</span>
                <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                  {invite.emailHint ?? "No note"} · {formatDate(invite.createdAt, "MMM d, yyyy")}
                  {invite.usedByName ? ` · used by ${invite.usedByName}` : ""}
                </span>
                <Badge
                  variant={invite.status === "available" ? "success" : invite.status === "used" ? "muted" : "destructive"}
                >
                  {invite.status}
                </Badge>
                {invite.status === "available" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => revoke(invite.id)}
                    loading={busy === `revoke-${invite.id}`}
                  >
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
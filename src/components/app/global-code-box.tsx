"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { joinProjectByCodeAction } from "@/server/actions/join";

/**
 * One code field reachable from every app page. Project codes join a project;
 * anything that is not a project code is handed to the organization/institution
 * join screen, which validates it there.
 */
export function GlobalCodeBox({ className }: { className?: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    const value = code.trim();
    if (!value) return;
    const tokenMatch = /^(?:.*\/join\/)?([0-9a-f]{32,64})$/i.exec(value);
    if (tokenMatch) {
      setOpen(false);
      setCode("");
      router.push(`/join/${tokenMatch[1]}`);
      return;
    }
    const normalized = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (normalized.length !== 8) {
      const orgMatch = /^[A-Z0-9]{8}$/i.test(value.trim());
      if (orgMatch) {
        setOpen(false);
        setCode("");
        router.push(`/app/organization?code=${value.trim().toUpperCase()}`);
        return;
      }
      toast.error("Enter an 8-character code, a join link or a QR token.");
      return;
    }
    setBusy(true);
    const result = await joinProjectByCodeAction(normalized);
    setBusy(false);
    if (!result.ok) {
      setOpen(false);
      setCode("");
      router.push(`/app/organization?code=${normalized}`);
      return;
    }
    toast.success(result.message ?? "You joined the project.");
    setOpen(false);
    setCode("");
    router.push(`/app/projects/${result.data!.projectId}`);
    router.refresh();
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={className}
        onClick={() => setOpen(true)}
        aria-label="Enter a code"
        title="Enter a join code"
      >
        <KeyRound />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-4" /> Enter a code
            </DialogTitle>
            <DialogDescription>
              Paste a project code, an organization or institution code, or a join link. We send project codes to the
              project join flow and everything else to the organization join screen.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <Input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="ABCD2345 or https://…/join/…"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              className="text-center font-mono text-[16px] tracking-[0.18em]"
              aria-label="Join or invite code"
              maxLength={200}
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !code.trim()} loading={busy}>
                Continue
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
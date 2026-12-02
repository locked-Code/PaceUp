"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { joinProjectByCodeAction } from "@/server/actions/join";

export function JoinCodeEntry({ className }: { className?: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    if (code.length !== 8) {
      toast.error("Join codes are exactly 8 characters.");
      return;
    }
    setBusy(true);
    const result = await joinProjectByCodeAction(code);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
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
      <Button type="button" variant="outline" className={className} onClick={() => setOpen(true)}>
        <KeyRound /> Enter join code
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-4" /> Join with an 8-character code
            </DialogTitle>
            <DialogDescription>
              Use the code the project owner generated. No camera needed — codes expire after 7 days and the owner can
              rotate them at any time.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <Input
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
              placeholder="ABCD2345"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              className="text-center font-mono text-[22px] tracking-[0.35em]"
              maxLength={8}
              aria-label="Project join code"
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || code.length !== 8} loading={busy}>
                Join project
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
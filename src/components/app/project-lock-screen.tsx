"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { PasscodePrompt } from "@/components/app/passcode-prompt";
import { markScopeUnlocked } from "@/lib/passcode-session";
import { verifyProjectPasscodeAction } from "@/server/actions/passcodes";

export function ProjectLockScreen({ projectId }: { projectId: string }) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-sm py-10">
      <div className="rounded-xl border border-border bg-card p-7 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
            <LockKeyhole className="size-3" />
            Project locked
          </span>
        </div>
        <PasscodePrompt
          title="Enter this project's passcode"
          description="This workspace has its own 5-digit passcode. Unlocking it stays valid on this device for about 15 minutes."
          submitLabel="Unlock project"
          onVerify={async (code) => {
            const result = await verifyProjectPasscodeAction({ projectId, passcode: code });
            if (!result.ok) return { ok: false, error: result.error };
            markScopeUnlocked(`project:${projectId}`);
            router.refresh();
            return { ok: true };
          }}
        />
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import { LockKeyhole, LogOut } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { PASSCODE_UNLOCKED_EVENT } from "@/lib/app-events";
import { markScopeUnlocked } from "@/lib/passcode-session";
import { PasscodePrompt } from "@/components/app/passcode-prompt";
import type { PasscodeScope } from "@/lib/types";
import { logoutAction, verifyPasscodeAction } from "@/server/actions/auth";

export function PasscodeGate({
  hasPasscode,
  scopes = ["app"],
  required = true,
  children,
}: {
  hasPasscode: boolean;
  scopes?: PasscodeScope[];
  required?: boolean;
  children: React.ReactNode;
}) {
  const [unlocked, setUnlocked] = React.useState(false);
  const protectsApp = !scopes.length || scopes.includes("app");

  if (!required || !hasPasscode || !protectsApp || unlocked) return <>{children}</>;

  return (
    <div className="fixed inset-0 z-[400] overflow-y-auto bg-background">
      <div className="flex min-h-dvh items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm rounded-xl border border-border bg-card p-7 shadow-sm">
          <div className="flex items-center justify-between">
            <Logo href="/app" size={30} />
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
              <LockKeyhole className="size-3" />
              Locked
            </span>
          </div>

          <PasscodePrompt
            title="Enter your passcode"
            description="Your 5-digit passcode protects the features you selected; your account password still secures the session."
            onVerify={async (code) => {
              const result = await verifyPasscodeAction({ passcode: code });
              if (!result.ok) return { ok: false, error: result.error };
              markScopeUnlocked("app");
              window.dispatchEvent(new Event(PASSCODE_UNLOCKED_EVENT));
              setUnlocked(true);
              return { ok: true };
            }}
            footer={
              <form action={logoutAction} className="mt-3">
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1.5 text-[12px] font-medium text-muted-foreground hover:text-foreground"
                >
                  <LogOut className="size-3.5" /> Sign out instead
                </button>
              </form>
            }
          />
        </div>
      </div>
    </div>
  );
}

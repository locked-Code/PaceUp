"use client";

import * as React from "react";
import { LockKeyhole } from "lucide-react";
import { PasscodePrompt } from "@/components/app/passcode-prompt";
import { isScopeUnlocked, markScopeUnlocked } from "@/lib/passcode-session";
import type { PasscodeScope } from "@/lib/types";
import { verifyPasscodeAction } from "@/server/actions/auth";

export function ScopePasscodeGate({
  scope,
  title,
  description,
  enabled,
  children,
}: {
  scope: Exclude<PasscodeScope, "app">;
  title: string;
  description: string;
  enabled: boolean;
  children: React.ReactNode;
}) {
  const [unlocked, setUnlocked] = React.useState(false);

  React.useEffect(() => {
    if (enabled && isScopeUnlocked(scope)) setUnlocked(true);
  }, [enabled, scope]);

  React.useEffect(() => {
    if (!enabled || unlocked) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [enabled, unlocked]);

  if (!enabled || unlocked) return <>{children}</>;

  return (
    <>
      {children}
      <div className="fixed inset-0 z-[390] overflow-y-auto bg-background">
        <div className="flex min-h-dvh items-center justify-center px-4 py-10">
          <div className="w-full max-w-sm rounded-xl border border-border bg-card p-7 shadow-sm">
            <div className="flex justify-center">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
                <LockKeyhole className="size-3" />
                Protected area
              </span>
            </div>
            <PasscodePrompt
              title={title}
              description={description}
              onVerify={async (code) => {
                const result = await verifyPasscodeAction({ passcode: code, scope });
                if (!result.ok) return { ok: false, error: result.error };
                markScopeUnlocked(scope);
                setUnlocked(true);
                return { ok: true };
              }}
            />
          </div>
        </div>
      </div>
    </>
  );
}

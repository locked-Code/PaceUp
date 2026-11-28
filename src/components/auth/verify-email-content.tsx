"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowRight, CheckCircle2, Loader2, MailCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resendVerificationAction, verifyEmailAction } from "@/server/actions/auth";

export function VerifyEmailContent({
  token,
  email,
  alreadyVerified,
  nextPath,
  devMode,
}: {
  token?: string;
  email?: string;
  alreadyVerified: boolean;
  nextPath: string;
  devMode: boolean;
}) {
  const [state, setState] = useState<"idle" | "verifying" | "verified" | "error">(
    alreadyVerified ? "verified" : token ? "verifying" : "idle"
  );
  const [error, setError] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ran = useRef(false);

  useEffect(() => {
    if (!token || alreadyVerified || ran.current) return;
    ran.current = true;
    (async () => {
      const res = await verifyEmailAction(token);
      if (res.ok) {
        setState("verified");
        toast.success("Email verified");
      } else {
        setError(res.error);
        setState("error");
      }
    })();
  }, [token, alreadyVerified]);

  function resend() {
    startTransition(async () => {
      const res = await resendVerificationAction();
      if (!res.ok) {
        toast.error("Could not resend", { description: res.error });
        return;
      }
      setDevToken(res.data?.devToken ?? null);
      toast.success("Verification email sent");
    });
  }

  if (state === "verifying") {
    return (
      <div className="space-y-4 text-center">
        <Loader2 className="mx-auto size-10 animate-spin text-primary" />
        <h1 className="text-[22px] font-semibold tracking-tight">Verifying your email…</h1>
        <p className="text-[13px] text-muted-foreground">This only takes a moment.</p>
      </div>
    );
  }

  if (state === "verified") {
    return (
      <div className="space-y-5 text-center">
        <CheckCircle2 className="mx-auto size-11 text-emerald-600" />
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Email verified</h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            {email ? `${email} is confirmed.` : "Your email address is confirmed."} You can head back to your
            workspace.
          </p>
        </div>
        <Button asChild className="w-full">
          <Link href={nextPath}>
            Continue <ArrowRight />
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex size-11 items-center justify-center rounded-lg bg-primary/10">
        <MailCheck className="size-5 text-primary" />
      </div>
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">
          {state === "error" ? "That link didn't work" : "Verify your email"}
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          {state === "error"
            ? error
            : email
              ? `We sent a verification link to ${email}. Open it on any device to confirm your address.`
              : "Open the verification link from your email to confirm your address."}
        </p>
      </div>

      {state === "error" && (
        <div className="flex items-start gap-2 rounded-[4px] border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[12px] text-amber-800 dark:text-amber-300">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          Links expire after 24 hours and can only be used once.
        </div>
      )}

      {devToken && (
        <div className="rounded-[4px] border border-amber-500/30 bg-amber-500/5 p-3 text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
          <p className="font-medium">Development mode</p>
          <p className="mt-1">
            Email delivery is not configured. Use this one-time link:{" "}
            <Link href={`/verify-email?token=${devToken}`} className="break-all font-mono underline underline-offset-2">
              /verify-email?token={devToken.slice(0, 12)}…
            </Link>
          </p>
        </div>
      )}

      {devMode && !devToken && (
        <p className="text-[11px] text-muted-foreground">
          Email delivery may use the development mailbox in this environment. Ask an administrator if you do not
          receive the message.
        </p>
      )}

      <Button variant="outline" className="w-full" onClick={resend} loading={pending}>
        Resend verification email
      </Button>
      <p className="text-center text-[12px] text-muted-foreground">
        <Link href={nextPath} className="hover:text-foreground">
          Skip for now — you can verify later in settings
        </Link>
      </p>
    </div>
  );
}

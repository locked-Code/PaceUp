"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, MessageSquare, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resendPhoneAction, startPhoneVerificationAction, verifyPhoneAction } from "@/server/actions/auth";

function maskPhone(phone: string | null): string {
  if (!phone) return "";
  if (phone.length <= 4) return phone;
  return `${"•".repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}`;
}

export function VerifyPhoneForm({
  initialPhone,
  smsConfigured,
  devMode,
}: {
  initialPhone: string | null;
  smsConfigured: boolean;
  devMode: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [hasPhone, setHasPhone] = useState(Boolean(initialPhone));
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(!initialPhone);

  useEffect(() => {
    if (!devMode) return;
    try {
      const stored = sessionStorage.getItem("paceup_dev_otp");
      if (stored) setDevCode(stored);
    } catch {
      /* storage unavailable */
    }
  }, [devMode]);

  function savePhone(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await startPhoneVerificationAction({ phone });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setHasPhone(true);
      setEditing(false);
      setDevCode(res.data?.devCode ?? null);
      try {
        if (res.data?.devCode) sessionStorage.setItem("paceup_dev_otp", res.data.devCode);
      } catch {
        /* storage unavailable */
      }
      toast.success("Verification code sent");
    });
  }

  function submitCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await verifyPhoneAction({ code });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      try {
        sessionStorage.removeItem("paceup_dev_otp");
      } catch {
        /* storage unavailable */
      }
      toast.success("Phone verified");
      router.push("/onboarding");
      router.refresh();
    });
  }

  function resend() {
    setError(null);
    startTransition(async () => {
      const res = await resendPhoneAction();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDevCode(res.data?.devCode ?? null);
      try {
        if (res.data?.devCode) sessionStorage.setItem("paceup_dev_otp", res.data.devCode);
      } catch {
        /* storage unavailable */
      }
      toast.success("A new code was sent");
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex size-11 items-center justify-center rounded-lg bg-primary/10">
        <Smartphone className="size-5 text-primary" />
      </div>
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Verify your phone</h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          {hasPhone && !editing
            ? `Enter the 6-digit code we sent to ${maskPhone(phone)}.`
            : "Add a phone number so teammates can be sure it's you. We send a one-time code by SMS."}
        </p>
      </div>

      {!hasPhone || editing ? (
        <form onSubmit={savePhone} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone number</Label>
            <Input
              id="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+237 6 12 34 56 78"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
            <p className="text-[11px] text-muted-foreground">Include the country code, e.g. +237, +233, +49.</p>
          </div>
          {error && <p className="text-[12px] text-destructive">{error}</p>}
          <Button type="submit" className="w-full" loading={pending}>
            {!pending && <MessageSquare />} Send verification code
          </Button>
          {initialPhone && (
            <Button type="button" variant="ghost" className="w-full" onClick={() => setEditing(false)}>
              Keep {maskPhone(initialPhone)}
            </Button>
          )}
        </form>
      ) : (
        <form onSubmit={submitCode} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="code">6-digit code</Label>
            <Input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              className="text-center font-mono text-lg tracking-[0.4em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              required
            />
          </div>

          {devCode && (
            <div className="rounded-[4px] border border-amber-500/30 bg-amber-500/5 p-3 text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
              <p className="font-medium">Development mode</p>
              <p className="mt-1">
                SMS is not configured, so the code is shown here:{" "}
                <button
                  type="button"
                  onClick={() => setCode(devCode)}
                  className="font-mono font-semibold underline underline-offset-2"
                >
                  {devCode}
                </button>
              </p>
            </div>
          )}
          {!smsConfigured && !devCode && (
            <p className="text-[11px] text-muted-foreground">
              SMS delivery is not configured on this deployment. Use the code from the development mailbox or ask
              an administrator.
            </p>
          )}

          {error && <p className="text-[12px] text-destructive">{error}</p>}

          <Button type="submit" className="w-full" loading={pending}>
            {!pending && <ShieldCheck />} Verify and continue
          </Button>
          <div className="flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={resend}
              disabled={pending}
              className="font-medium text-primary hover:underline disabled:opacity-50"
            >
              Resend code
            </button>
            <button type="button" onClick={() => setEditing(true)} className="text-muted-foreground hover:text-foreground">
              Use a different number
            </button>
          </div>
        </form>
      )}

      <div className="rounded-[4px] border border-border bg-muted/30 p-3">
        <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : <ShieldCheck className="size-3.5" />}
          Codes expire after 10 minutes and are stored only as hashes.
        </p>
      </div>

      <p className="text-center text-[11px] text-muted-foreground">
        Wrong account?{" "}
        <Link href="/login" className="underline underline-offset-2">
          Sign in again
        </Link>
      </p>
    </div>
  );
}

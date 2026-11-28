"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordAction } from "@/server/actions/auth";

export function ForgotPasswordForm({ devHint }: { devHint?: string | null }) {
  const [pending, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await forgotPasswordAction({ email });
      if (!res.ok) {
        toast.error("Request failed", { description: res.error });
        return;
      }
      setSent(true);
    });
  }

  if (sent) {
    return (
      <div className="space-y-5 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10">
          <MailCheck className="size-6 text-primary" />
        </span>
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Check your inbox</h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            If an account exists for <span className="font-medium text-foreground">{email}</span>, a reset link is
            on its way. The link expires in one hour.
          </p>
        </div>
        {devHint && (
          <div className="rounded-[4px] border border-amber-500/30 bg-amber-500/5 p-3 text-left text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
            <p className="font-medium">Development mailbox</p>
            <p className="mt-1">
              Email delivery is not configured, so the message was queued locally. Open{" "}
              <Link href="/dev/mail" className="underline underline-offset-2">
                /dev/mail
              </Link>{" "}
              to read it.
            </p>
          </div>
        )}
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">
            <ArrowLeft /> Back to sign in
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Reset your password</h1>
        <p className="mt-1.5 text-[13px] text-muted-foreground">
          Enter the email you use for PaceUp and we will send a secure reset link.
        </p>
      </div>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" loading={pending}>
          Send reset link
        </Button>
      </form>
      <p className="text-center text-[12px] text-muted-foreground">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

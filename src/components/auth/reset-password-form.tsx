"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetPasswordAction } from "@/server/actions/auth";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const res = await resetPasswordAction({
        token,
        password: String(formData.get("password") ?? ""),
        confirm: String(formData.get("confirm") ?? ""),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDone(true);
      toast.success("Password updated");
      setTimeout(() => router.push("/login"), 1200);
    });
  }

  if (!token) {
    return (
      <div className="space-y-4 text-center">
        <h1 className="text-[22px] font-semibold tracking-tight">Reset link missing</h1>
        <p className="text-[13px] text-muted-foreground">
          Open the full link from your email, or request a new one.
        </p>
        <Button asChild className="w-full">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
        <h1 className="text-[22px] font-semibold tracking-tight">Password updated</h1>
        <p className="text-[13px] text-muted-foreground">Taking you to the sign-in page…</p>
        <Button asChild className="w-full">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Choose a new password</h1>
        <p className="mt-1.5 text-[13px] text-muted-foreground">
          Use at least 8 characters with uppercase, lowercase and a number.
        </p>
      </div>
      <form action={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="password">New password</Label>
          <Input id="password" name="password" type="password" autoComplete="new-password" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm">Confirm password</Label>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
        </div>
        {error && (
          <div role="alert" className="rounded-[4px] border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
            {error}
          </div>
        )}
        <Button type="submit" className="w-full" loading={pending}>
          {!pending && <KeyRound />} Update password
        </Button>
      </form>
    </div>
  );
}

"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Eye, EyeOff, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/controls";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { COUNTRY_CODES, countryName } from "@/lib/countries";
import { registerAction } from "@/server/actions/auth";

function passwordChecks(value: string) {
  return [
    { label: "8+ characters", ok: value.length >= 8 },
    { label: "Uppercase", ok: /[A-Z]/.test(value) },
    { label: "Lowercase", ok: /[a-z]/.test(value) },
    { label: "Number", ok: /[0-9]/.test(value) },
  ];
}

export function RegisterForm({ providers }: { providers: { google: boolean; github: boolean } }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const countries = useMemo(
    () =>
      [...COUNTRY_CODES]
        .map((code) => ({ code, name: countryName(code) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    []
  );
  const timezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  }, []);
  const checks = passwordChecks(password);

  function onSubmit(formData: FormData) {
    setErrors({});
    setFormError(null);
    if (!accepted) {
      setErrors({ acceptTerms: "You must accept the terms and privacy notice." });
      return;
    }
    const payload = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      country: String(formData.get("country") ?? ""),
      timezone: String(formData.get("timezone") ?? timezone),
      profession: String(formData.get("profession") ?? ""),
      acceptTerms: true as const,
    };
    startTransition(async () => {
      const res = await registerAction(payload);
      if (!res.ok) {
        const flat: Record<string, string> = {};
        for (const [key, value] of Object.entries(res.fieldErrors ?? {})) flat[key] = value[0] ?? "";
        setErrors(flat);
        setFormError(res.error);
        return;
      }
      if (res.data?.devOtpCode) {
        try {
          sessionStorage.setItem("paceup_dev_otp", res.data.devOtpCode);
        } catch {
          /* storage unavailable */
        }
      }
      toast.success("Account created", {
        description: "Verify your phone number to continue.",
        duration: 6000,
      });
      router.push(res.data?.redirectTo ?? "/verify-phone");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Create your account</h1>
        <p className="mt-1.5 text-[13px] text-muted-foreground">Free plan · 15 MB storage · No card required.</p>
      </div>

      <OAuthButtons {...providers} />

      <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> or with email <span className="h-px flex-1 bg-border" />
      </div>

      <form action={onSubmit} className="space-y-3.5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="name">Full name</Label>
            <Input id="name" name="name" autoComplete="name" placeholder="Amara Okoye" aria-invalid={Boolean(errors.name)} />
            {errors.name && <p className="text-[11px] text-destructive">{errors.name}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profession">Profession <span className="text-muted-foreground">(optional)</span></Label>
            <Input id="profession" name="profession" placeholder="Product designer" />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" aria-invalid={Boolean(errors.email)} />
          {errors.email && <p className="text-[11px] text-destructive">{errors.email}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone number</Label>
          <Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="+237 6 12 34 56 78" aria-invalid={Boolean(errors.phone)} />
          <p className="text-[11px] text-muted-foreground">Include your country code. We verify this number during sign-up.</p>
          {errors.phone && <p className="text-[11px] text-destructive">{errors.phone}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Create a strong password"
              className="pr-10"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(errors.password)}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-[3px] p-1 text-muted-foreground hover:text-foreground"
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {checks.map((check) => (
              <span
                key={check.label}
                className={
                  check.ok
                    ? "inline-flex items-center gap-1 rounded-[3px] bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300"
                    : "inline-flex items-center gap-1 rounded-[3px] bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                }
              >
                <Check className="size-2.5" /> {check.label}
              </span>
            ))}
          </div>
          {errors.password && <p className="text-[11px] text-destructive">{errors.password}</p>}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="country">Country</Label>
            <select
              id="country"
              name="country"
              defaultValue=""
              className="flex h-9 w-full rounded-[4px] border border-input bg-card px-3 text-[13px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Select country</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="timezone">Time zone</Label>
            <Input id="timezone" name="timezone" defaultValue={timezone} />
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-[4px] border border-border bg-muted/30 p-3">
          <Checkbox
            id="acceptTerms"
            checked={accepted}
            onCheckedChange={(v) => setAccepted(v === true)}
            aria-invalid={Boolean(errors.acceptTerms)}
            className="mt-0.5"
          />
          <label htmlFor="acceptTerms" className="text-[11px] leading-relaxed text-muted-foreground">
            I agree to the{" "}
            <Link href="/legal/terms" className="font-medium text-primary hover:underline" target="_blank">
              terms of service
            </Link>{" "}
            and{" "}
            <Link href="/legal/privacy" className="font-medium text-primary hover:underline" target="_blank">
              privacy notice
            </Link>
            .
          </label>
        </div>
        {errors.acceptTerms && <p className="text-[11px] text-destructive">{errors.acceptTerms}</p>}

        {formError && !Object.keys(errors).length && (
          <div role="alert" className="rounded-[4px] border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
            {formError}
          </div>
        )}

        <Button type="submit" className="w-full" loading={pending}>
          {!pending && <UserPlus />} Create account
        </Button>
      </form>

      <p className="text-center text-[12px] text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

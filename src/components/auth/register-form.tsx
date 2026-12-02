"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Sparkles, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox, Progress } from "@/components/ui/controls";
import { Logo } from "@/components/brand/logo";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { COUNTRY_CODES, countryName } from "@/lib/countries";
import { registerAction } from "@/server/actions/auth";

const POLICIES = [
  { key: "terms", label: "Terms of service", href: "/legal/terms" },
  { key: "privacy", label: "Privacy notice", href: "/legal/privacy" },
  { key: "security", label: "Security practices", href: "/legal/security" },
  { key: "billing", label: "Billing & checkout", href: "/legal/billing" },
  { key: "refunds", label: "Refund policy", href: "/legal/refunds" },
] as const;

type PolicyKey = (typeof POLICIES)[number]["key"];

function passwordChecks(value: string) {
  return [
    { label: "8+ characters", ok: value.length >= 8 },
    { label: "Uppercase", ok: /[A-Z]/.test(value) },
    { label: "Lowercase", ok: /[a-z]/.test(value) },
    { label: "Number", ok: /[0-9]/.test(value) },
  ];
}

export function RegisterForm({ providers }: { providers: Record<"google" | "github" | "twitter" | "apple", boolean> }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState(0);
  const [accepted, setAccepted] = useState<Record<PolicyKey, boolean>>({
    terms: false,
    privacy: false,
    security: false,
    billing: false,
    refunds: false,
  });
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const allAccepted = POLICIES.every((policy) => accepted[policy.key]);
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
    if (!allAccepted) {
      setStep(1);
      setFormError("Accept every policy before creating your account.");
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
      testerCode: String(formData.get("testerCode") ?? "") || undefined,
      acceptTerms: true as const,
      acceptPolicies: true as const,
      policies: POLICIES.map((policy) => policy.key),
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
      toast.success(res.data?.trialStarted === false ? "Account created" : "Trial started", {
        description:
          res.data?.trialStarted === false
            ? "This device already used the 7-day trial. You start on the Free plan: 2 projects and 20 MB of storage."
            : "You have 7 days and 3 project creations, then the Free plan keeps 2 projects and 20 MB.",
        duration: 7000,
      });
      router.push(res.data?.redirectTo ?? "/onboarding");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span>Step {step + 1} of 3</span>
        <span>{step === 0 ? "Platform overview" : step === 1 ? "Policies" : "Your account"}</span>
      </div>
      <Progress value={((step + 1) / 3) * 100} className="h-1.5" />

      {step === 0 && (
        <div className="space-y-5">
          <Logo size={34} />
          <div>
            <p className="label-caps text-primary">Plan Smart. Move Forward.</p>
            <h1 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.03em]">
              One clear plan from idea to approved delivery.
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              PaceUp turns a project into phases, batches and tasks with named owners, review gates and a live picture
              of what is actually moving.
            </p>
          </div>
          <ul className="space-y-2.5 text-[12px] text-muted-foreground">
            {[
              "Plan with phases, batches and dependent tasks",
              "Assign owners, reviewers and team leads",
              "Prove progress with review-approved completion",
              "Chat, share files and keep decisions in one place on paid plans",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2">
                <span className="mt-0.5 flex size-4 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Check className="size-2.5" />
                </span>
                {line}
              </li>
            ))}
          </ul>
          <div className="rounded-[6px] border border-border bg-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
            The Free plan is permanent: 2 projects and 20 MB of file storage, no card required. New devices also get a
            7-day trial that allows a 3rd project creation; paid plans add more room, chat and advanced planning.
          </div>
          <Button className="w-full" onClick={() => setStep(1)}>
            Next <ArrowRight />
          </Button>
          <p className="text-center text-[12px] text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-5">
          <div>
            <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Read and accept the policies</h1>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
              Every box is required. These links open in a new tab so you can read them before continuing.
            </p>
          </div>
          <div className="space-y-2">
            {POLICIES.map((policy) => (
              <label
                key={policy.key}
                htmlFor={`policy-${policy.key}`}
                className="flex cursor-pointer items-start gap-2.5 rounded-[6px] border border-border bg-card p-3"
              >
                <Checkbox
                  id={`policy-${policy.key}`}
                  checked={accepted[policy.key]}
                  onCheckedChange={(value) =>
                    setAccepted((current) => ({ ...current, [policy.key]: value === true }))
                  }
                  className="mt-0.5"
                />
                <span className="text-[12px] leading-relaxed">
                  I accept the{" "}
                  <Link
                    href={policy.href}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-primary hover:underline"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {policy.label}
                  </Link>
                  .
                </span>
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep(0)}>
              <ArrowLeft /> Back
            </Button>
            <Button className="flex-1" disabled={!allAccepted} onClick={() => setStep(2)}>
              {allAccepted ? "Continue" : `Accept all ${POLICIES.length} policies`} <ArrowRight />
            </Button>
          </div>
          <p className="text-center text-[11px] text-muted-foreground">
            Need help? Read the <Link href="/docs" className="font-medium text-primary hover:underline">documentation</Link>{" "}
            or <Link href="/contact" className="font-medium text-primary hover:underline">contact support</Link>.
          </p>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <div>
            <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Create your account</h1>
            <p className="mt-1.5 text-[13px] text-muted-foreground">
              7-day trial · Free plan included · 2 projects · 20 MB storage · No card required.
            </p>
          </div>

          <OAuthButtons
            {...providers}
            policiesAccepted={allAccepted}
            disabledReason="Accept all policies first to continue with Google or GitHub."
          />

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
                <Label htmlFor="profession">
                  Profession <span className="text-muted-foreground">(optional)</span>
                </Label>
                <Input id="profession" name="profession" placeholder="Product designer" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                aria-invalid={Boolean(errors.email)}
              />
              {errors.email && <p className="text-[11px] text-destructive">{errors.email}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">
                Phone <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="+237 6 12 34 56 78" />
              <p className="text-[11px] text-muted-foreground">
                No SMS verification is required. Phone is only a profile field on PaceUp.
              </p>
              {errors.phone && <p className="text-[11px] text-destructive">{errors.phone}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="testerCode">
                Tester code <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="testerCode"
                name="testerCode"
                autoComplete="off"
                placeholder="PT-XXXX-XXXX"
                className="font-mono uppercase"
                aria-invalid={Boolean(errors.testerCode)}
              />
              <p className="text-[11px] text-muted-foreground">
                Issued by the platform admin for launch testing. Gives 7 days of access on this account.
              </p>
              {errors.testerCode && <p className="text-[11px] text-destructive">{errors.testerCode}</p>}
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
                  onChange={(event) => setPassword(event.target.value)}
                  aria-invalid={Boolean(errors.password)}
                />
                <button
                  type="button"
                  onClick={() => setShow((value) => !value)}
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
                  {countries.map((country) => (
                    <option key={country.code} value={country.code}>
                      {country.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="timezone">Time zone</Label>
                <Input id="timezone" name="timezone" defaultValue={timezone} />
              </div>
            </div>

            {formError && !Object.keys(errors).length && (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive"
              >
                {formError}
              </div>
            )}

            <Button type="submit" className="w-full" loading={pending}>
              {!pending && <UserPlus />} Create account
            </Button>
          </form>

          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <button type="button" onClick={() => setStep(1)} className="inline-flex items-center gap-1 font-medium hover:text-foreground">
              <ArrowLeft className="size-3" /> Policies
            </button>
            <Link href="/docs" className="inline-flex items-center gap-1 font-medium hover:text-foreground">
              <Sparkles className="size-3" /> Documentation
            </Link>
          </div>

          <p className="text-center text-[12px] text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
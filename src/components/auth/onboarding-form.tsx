"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/controls";
import { COUNTRY_CODES, countryName } from "@/lib/countries";
import { completeOnboardingAction } from "@/server/actions/auth";

const SUGGESTED_SKILLS = [
  "Project management",
  "Product design",
  "Frontend development",
  "Backend development",
  "Data analysis",
  "Marketing",
  "Research",
  "Operations",
  "Writing",
  "QA & testing",
];

const FALLBACK_ZONES = [
  "UTC",
  "Africa/Douala",
  "Africa/Lagos",
  "Africa/Accra",
  "Africa/Nairobi",
  "Africa/Johannesburg",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "America/Sao_Paulo",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

function timezoneOptions(): string[] {
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
    const list = supported?.("timeZone");
    if (list && list.length > 20) return list;
  } catch {
    /* fall through */
  }
  return FALLBACK_ZONES;
}

export function OnboardingForm({
  defaults,
}: {
  defaults: { name: string; profession: string; country: string; timezone: string; skills: string[]; bio: string };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(defaults.name);
  const [profession, setProfession] = useState(defaults.profession);
  const [country, setCountry] = useState(defaults.country);
  const [timezone, setTimezone] = useState(defaults.timezone || "UTC");
  const [skills, setSkills] = useState<string[]>(defaults.skills);
  const [skillDraft, setSkillDraft] = useState("");
  const [bio, setBio] = useState(defaults.bio);
  const [error, setError] = useState<string | null>(null);

  const countries = useMemo(
    () => [...COUNTRY_CODES].map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name)),
    []
  );
  const zones = useMemo(timezoneOptions, []);
  const steps = ["About you", "Location", "Experience"];

  function addSkill(raw: string) {
    const value = raw.trim().replace(/,$/, "").slice(0, 40);
    if (!value || skills.includes(value) || skills.length >= 30) return;
    setSkills([...skills, value]);
    setSkillDraft("");
  }

  function next() {
    setError(null);
    if (step === 0 && name.trim().length < 2) {
      setError("Enter your full name to continue.");
      return;
    }
    if (step === 1 && !timezone.trim()) {
      setError("Choose your time zone.");
      return;
    }
    setStep((s) => Math.min(2, s + 1));
  }

  function finish() {
    setError(null);
    startTransition(async () => {
      const res = await completeOnboardingAction({
        name,
        profession,
        country,
        timezone,
        skills,
        bio,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success("You're all set", { description: "Your guided tour starts on the dashboard." });
      router.push("/app");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Sparkles className="size-3.5 text-primary" /> Step {step + 1} of 3 · {steps[step]}
        </div>
        <h1 className="mt-2 text-[26px] font-semibold tracking-[-0.02em]">Make PaceUp yours</h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          This information shapes your profile, time zone handling and portfolio. You can change everything later.
        </p>
        <Progress value={((step + 1) / 3) * 100} className="mt-4 h-1.5" />
      </div>

      {step === 0 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">Full name</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profession">Profession <span className="text-muted-foreground">(optional)</span></Label>
            <Input
              id="profession"
              value={profession}
              onChange={(e) => setProfession(e.target.value)}
              placeholder="Product manager, developer, researcher…"
            />
          </div>
          <div className="rounded-[4px] border border-border bg-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
            Your email is private. Name, profession and bio follow the profile visibility you choose in settings.
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="country">Country</Label>
            <select
              id="country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="flex h-9 w-full rounded-[4px] border border-input bg-card px-3 text-[13px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Prefer not to say</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="timezone">Time zone</Label>
            <select
              id="timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="flex h-9 w-full rounded-[4px] border border-input bg-card px-3 text-[13px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-muted-foreground">
              Project schedules validate dates against the project's time zone, so this keeps deadlines consistent.
            </p>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="skill">Skills</Label>
            <div className="flex gap-2">
              <Input
                id="skill"
                value={skillDraft}
                onChange={(e) => setSkillDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addSkill(skillDraft);
                  }
                }}
                placeholder="Type a skill and press Enter"
                maxLength={40}
              />
              <Button type="button" variant="outline" size="icon" onClick={() => addSkill(skillDraft)} aria-label="Add skill">
                <Plus />
              </Button>
            </div>
            {skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 rounded-[3px] border border-border bg-card px-2 py-0.5 text-[11px]"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => setSkills(skills.filter((s) => s !== skill))}
                      className="text-muted-foreground hover:text-foreground"
                      aria-label={`Remove ${skill}`}
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {SUGGESTED_SKILLS.filter((s) => !skills.includes(s))
                .slice(0, 6)
                .map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => addSkill(s)}
                    className="rounded-[3px] border border-dashed border-border px-2 py-0.5 text-[10px] text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  >
                    + {s}
                  </button>
                ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="bio">Short bio <span className="text-muted-foreground">(optional)</span></Label>
              <span className="text-[10px] text-muted-foreground">{bio.length}/1000</span>
            </div>
            <Textarea
              id="bio"
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 1000))}
              rows={4}
              placeholder="What do you work on? What are you known for?"
            />
          </div>
        </div>
      )}

      {error && <p className="text-[12px] text-destructive">{error}</p>}

      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="ghost"
          onClick={() => (step === 0 ? router.push("/app") : setStep((s) => s - 1))}
          disabled={pending}
        >
          <ArrowLeft /> {step === 0 ? "Skip for now" : "Back"}
        </Button>
        {step < 2 ? (
          <Button type="button" onClick={next}>
            Continue <ArrowRight />
          </Button>
        ) : (
          <Button type="button" onClick={finish} loading={pending}>
            {!pending && <Check />} Finish setup
          </Button>
        )}
      </div>

      <p className="text-center text-[11px] text-muted-foreground">
        Need to verify your email too?{" "}
        <Link href="/verify-email" className="underline underline-offset-2">
          Send a verification link
        </Link>
      </p>
    </div>
  );
}

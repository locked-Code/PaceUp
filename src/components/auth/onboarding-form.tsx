"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, LocateFixed, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/controls";
import { COUNTRY_CODES, countryName } from "@/lib/countries";
import { countryForTimeZone } from "@/lib/timezone-country";
import { captureDeviceFix, type DeviceFix } from "@/lib/map/device-location";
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

function deviceTimeZone(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone || null;
  } catch {
    return null;
  }
}

export function OnboardingForm({
  defaults,
  detectedCountry = "",
}: {
  defaults: { name: string; profession: string; country: string; timezone: string; skills: string[]; bio: string };
  detectedCountry?: string;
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
  const [fix, setFix] = useState<DeviceFix | null>(null);
  const [locating, setLocating] = useState(false);
  const [denied, setDenied] = useState(false);
  const [openDocs, setOpenDocs] = useState(true);

  // Detection runs after mount so the server-rendered markup and the first
  // client render match; values only change once React has hydrated.
  useEffect(() => {
    const zone = deviceTimeZone();
    if (zone && (!defaults.timezone || defaults.timezone === "UTC")) setTimezone(zone);

    if (!defaults.country) {
      const guess = detectedCountry || countryForTimeZone(zone) || "";
      if (guess && COUNTRY_CODES.includes(guess)) setCountry(guess);
    }
    // Detection is a one-time mount concern; later edits must not be overridden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const steps = ["About you", "Location", "Experience"];

  function addSkill(raw: string) {
    const value = raw.trim().replace(/,$/, "").slice(0, 40);
    if (!value || skills.includes(value) || skills.length >= 30) return;
    setSkills([...skills, value]);
    setSkillDraft("");
  }

  async function enableLocation() {
    setError(null);
    setLocating(true);
    const next = await captureDeviceFix();
    setLocating(false);
    if (!next) {
      setDenied(true);
      toast.error("Location not turned on", {
        description: "Location is required to finish setup. Allow it in your browser, then try again.",
      });
      return;
    }
    setDenied(false);
    setFix(next);
    if (next.timeZone) setTimezone(next.timeZone);
    if (next.country && COUNTRY_CODES.includes(next.country)) setCountry(next.country);
  }

  function next() {
    setError(null);
    if (step === 0 && name.trim().length < 2) {
      setError("Enter your full name to continue.");
      return;
    }
    if (step === 1 && !fix) {
      setError("Turn on your location to continue.");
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
        location: fix
          ? {
              latitude: fix.latitude,
              longitude: fix.longitude,
              accuracy: fix.accuracy,
              timeZone: fix.timeZone,
              region: fix.region,
              city: fix.city,
            }
          : undefined,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success("You're all set", { description: "Your guided tour starts on the dashboard." });
      router.push(openDocs ? "/docs/getting-started" : "/app");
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
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <LocateFixed className="size-4" />
              </span>
              <div className="space-y-1">
                <p className="text-[13px] font-medium">Turn on your location</p>
                <p className="text-[12px] leading-relaxed text-muted-foreground">
                  We read your device position once to set your country, region and time zone, and place you in the
                  right region on the member map — regional counts only, never an exact pin for other members.
                  Nothing is tracked while you browse.
                </p>
              </div>
            </div>

            {fix ? (
              <div className="mt-3 space-y-1.5 rounded-[6px] border border-emerald-500/40 bg-emerald-500/5 p-3">
                <p className="flex items-center gap-1.5 text-[12px] font-medium text-emerald-700 dark:text-emerald-400">
                  <Check className="size-3.5" /> Location enabled
                </p>
                <p className="text-[12px] text-foreground">
                  {[fix.city, fix.region, fix.country && COUNTRY_CODES.includes(fix.country) ? countryName(fix.country) : null]
                    .filter(Boolean)
                    .join(", ") || "Position captured"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {fix.timeZone ?? timezone}
                  {fix.accuracy ? ` · ±${Math.round(fix.accuracy)} m` : ""}
                </p>
                <div className="pt-1">
                  <Button type="button" size="sm" variant="outline" onClick={enableLocation} disabled={locating}>
                    {locating ? "Checking…" : "Update location"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                <Button type="button" onClick={enableLocation} loading={locating}>
                  {!locating && <LocateFixed />} Turn on location
                </Button>
                {denied && (
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Not shared. Location is required to finish setup — check that your browser allows location for
                    this site, then try again.
                  </p>
                )}
              </div>
            )}
          </div>

          <p className="text-[11px] text-muted-foreground">
            Time zone: {fix?.timeZone ?? timezone} — read from this device.
            {fix
              ? " Country and region come from your location fix."
              : " Turn on location to continue."}
          </p>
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
          <label className="flex items-start gap-2 rounded-[4px] border border-border bg-muted/20 p-3 text-[12px] text-muted-foreground">
            <input
              type="checkbox"
              checked={openDocs}
              onChange={(event) => setOpenDocs(event.target.checked)}
              className="mt-0.5 size-3.5"
            />
            <span>
              Open the{" "}
              <a
                href="/docs/getting-started"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-primary underline underline-offset-2"
              >
                getting-started guide
              </a>{" "}
              when I finish, so I know where everything is.
            </span>
          </label>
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
          <Button type="button" onClick={next} disabled={step === 1 && !fix}>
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

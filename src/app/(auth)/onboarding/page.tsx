import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { OnboardingForm } from "@/components/auth/onboarding-form";
import { COUNTRY_CODES } from "@/lib/countries";

export const metadata: Metadata = {
  title: "Welcome to PaceUp",
  description: "Set up your PaceUp profile.",
};

function ipCountry(value: string | null): string {
  const code = (value ?? "").trim().toUpperCase();
  if (code.length !== 2 || code === "XX" || code === "T1") return "";
  return COUNTRY_CODES.includes(code) ? code : "";
}

export default async function OnboardingPage() {
  const user = await requireUser();
  if (user.onboardingComplete) redirect("/app");

  const requestHeaders = await headers();

  return (
    <OnboardingForm
      detectedCountry={ipCountry(requestHeaders.get("cf-ipcountry"))}
      defaults={{
        name: user.name,
        profession: user.profession ?? "",
        country: user.country ?? "",
        timezone: user.timezone || "UTC",
        skills: user.skills ?? [],
        bio: user.bio ?? "",
      }}
    />
  );
}

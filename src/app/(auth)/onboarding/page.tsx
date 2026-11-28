import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { OnboardingForm } from "@/components/auth/onboarding-form";

export const metadata: Metadata = {
  title: "Welcome to PaceUp",
  description: "Set up your PaceUp profile.",
};

export default async function OnboardingPage() {
  const user = await requireUser();
  if (!user.phoneVerified) redirect("/verify-phone");
  if (user.onboardingComplete) redirect("/app");

  return (
    <OnboardingForm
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

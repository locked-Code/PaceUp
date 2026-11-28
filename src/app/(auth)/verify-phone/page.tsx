import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { smsConfigured } from "@/lib/mail";
import { VerifyPhoneForm } from "@/components/auth/verify-phone-form";

export const metadata: Metadata = {
  title: "Verify your phone",
  description: "Verify your phone number to finish creating your PaceUp account.",
};

export default async function VerifyPhonePage() {
  const user = await requireUser();
  if (user.phoneVerified) {
    redirect(user.onboardingComplete ? "/app" : "/onboarding");
  }
  return (
    <VerifyPhoneForm
      initialPhone={user.phone ?? null}
      smsConfigured={smsConfigured()}
      devMode={process.env.NODE_ENV === "development"}
    />
  );
}

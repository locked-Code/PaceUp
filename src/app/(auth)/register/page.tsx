import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { oauthProvidersVisible } from "@/server/services/oauth";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Create a free PaceUp account and start planning your first project.",
};

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(!user.phoneVerified ? "/verify-phone" : !user.onboardingComplete ? "/onboarding" : "/app");
  }
  return <RegisterForm providers={oauthProvidersVisible()} />;
}

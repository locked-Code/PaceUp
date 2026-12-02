import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { oauthProvidersVisible } from "@/server/services/oauth";
import { LoginForm } from "@/components/auth/login-form";
import { safeNextPath } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your PaceUp workspace to manage projects, tasks, approvals and team chat.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; registered?: string }>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (user) {
    redirect(!user.onboardingComplete ? "/onboarding" : "/app");
  }
  const providers = oauthProvidersVisible();
  return (
    <LoginForm
      next={params.next ? safeNextPath(params.next) : undefined}
      providers={providers}
      registered={params.registered === "1"}
    />
  );
}

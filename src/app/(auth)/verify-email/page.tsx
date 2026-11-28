import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { VerifyEmailContent } from "@/components/auth/verify-email-content";

export const metadata: Metadata = {
  title: "Verify email",
  description: "Confirm your PaceUp email address.",
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (!params.token && !user) redirect("/login");

  const nextPath = user
    ? !user.phoneVerified
      ? "/verify-phone"
      : !user.onboardingComplete
        ? "/onboarding"
        : "/app"
    : "/login";

  return (
    <VerifyEmailContent
      token={params.token}
      email={user?.email}
      alreadyVerified={Boolean(user?.emailVerified)}
      nextPath={nextPath}
      devMode={process.env.NODE_ENV === "development"}
    />
  );
}

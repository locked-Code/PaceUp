"use server";

import { AppError, ok, type ActionResult } from "@/lib/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { clientIp, setSessionCookie } from "@/lib/auth/session";
import { runAction } from "@/server/action-utils";
import { verifyFirebaseIdToken, provisionOAuthUser } from "@/server/services/oauth";

export async function oauthSignInAction(input: {
  idToken: string;
  provider: "google" | "github";
}): Promise<ActionResult<{ redirectTo: string }>> {
  return runAction(async () => {
    const ip = await clientIp();
    const result = checkRateLimit(`oauth:${ip}`, 12, 15 * 60 * 1000);
    if (!result.ok) {
      throw new AppError("Too many sign-in attempts. Please try again shortly.", { status: 429 });
    }
    if (!input.idToken || input.idToken.length < 20) {
      return { ok: false, error: "The provider did not return a valid token." };
    }
    const profile = await verifyFirebaseIdToken(input.idToken);
    if (profile.provider !== input.provider) {
      throw new AppError("Provider mismatch.", { status: 400 });
    }
    const user = await provisionOAuthUser(profile, ip);
    await setSessionCookie(user);
    const redirectTo = !user.phoneVerified ? "/verify-phone" : !user.onboardingComplete ? "/onboarding" : "/app";
    return ok({ redirectTo }, "Signed in.");
  });
}

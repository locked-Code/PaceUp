"use server";

import { AppError, ok, type ActionResult } from "@/lib/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { clientIp, setSessionCookie } from "@/lib/auth/session";
import { runAction } from "@/server/action-utils";
import { getDeviceId } from "@/server/services/trials";
import { verifyFirebaseIdToken, provisionOAuthUser, type OAuthProviderId } from "@/server/services/oauth";

export async function oauthSignInAction(input: {
  idToken: string;
  provider: OAuthProviderId;
  policiesAccepted?: boolean;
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
    const deviceId = await getDeviceId();
    const user = await provisionOAuthUser(profile, ip, deviceId, input.policiesAccepted === true);
    await setSessionCookie(user);
    const redirectTo = !user.onboardingComplete ? "/onboarding" : "/app";
    return ok({ redirectTo }, "Signed in.");
  });
}

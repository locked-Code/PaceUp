"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Github, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { oauthSignInAction } from "@/server/actions/oauth";

function friendlyOAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  if (code.includes("popup-closed-by-user") || code.includes("cancelled-popup-request")) {
    return "Sign-in was cancelled.";
  }
  if (code.includes("operation-not-allowed")) return "This provider is not enabled in Firebase yet.";
  if (code.includes("unauthorized-domain")) {
    return "This domain is not authorized for Firebase sign-in. Add it in the Firebase console.";
  }
  if (code.includes("popup-blocked")) return "Your browser blocked the sign-in window. Allow pop-ups and retry.";
  const message = err instanceof Error ? err.message : "Please try again.";
  return message;
}

export function OAuthButtons({ google, github }: { google: boolean; github: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState<"google" | "github" | null>(null);

  if (!google && !github) {
    return (
      <div className="rounded-[4px] border border-dashed border-border bg-muted/30 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
        Google and GitHub sign-in appear here once Firebase OAuth providers are configured for this deployment.
        Email sign-in works now.
      </div>
    );
  }

  async function start(provider: "google" | "github") {
    setPending(provider);
    try {
      const { signInWithOAuth } = await import("@/lib/auth/firebase-client");
      const idToken = await signInWithOAuth(provider);
      const res = await oauthSignInAction({ idToken, provider });
      if (!res.ok) {
        toast.error("Social sign-in failed", { description: res.error });
        return;
      }
      router.push(res.data?.redirectTo ?? "/app");
      router.refresh();
    } catch (err) {
      toast.error("Social sign-in failed", { description: friendlyOAuthError(err) });
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-2">
      {google && (
        <Button type="button" variant="outline" onClick={() => start("google")} disabled={pending !== null}>
          {pending === "google" ? <Loader2 className="animate-spin" /> : <GoogleMark />}
          Continue with Google
        </Button>
      )}
      {github && (
        <Button type="button" variant="outline" onClick={() => start("github")} disabled={pending !== null}>
          {pending === "github" ? <Loader2 className="animate-spin" /> : <Github />}
          Continue with GitHub
        </Button>
      )}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.94-2.91l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path fill="#FBBC05" d="M5.27 14.28a7.2 7.2 0 0 1 0-4.56V6.63H1.28a12 12 0 0 0 0 10.74l3.99-3.09Z" />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.44-3.44A11.96 11.96 0 0 0 12 0 12 12 0 0 0 1.28 6.63l3.99 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}

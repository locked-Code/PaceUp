"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Github, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { oauthSignInAction } from "@/server/actions/oauth";
import type { OAuthProviderId } from "@/server/services/oauth";

const LABELS: Record<OAuthProviderId, string> = {
  google: "Continue with Google",
  github: "Continue with GitHub",
  twitter: "Continue with X",
  apple: "Continue with Apple",
};

const ORDER: OAuthProviderId[] = ["google", "github", "twitter", "apple"];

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
  if (code.includes("web-storage-unsupported")) {
    return "Your browser blocks the site storage Firebase needs for sign-in. Allow cookies and site data, then retry.";
  }
  if (code.includes("internal-error") || code.includes("timeout") || code.includes("network-request-failed")) {
    return "Firebase could not complete the sign-in. Check that the provider is enabled, the OAuth client is valid and this domain is authorized in the Firebase console. The browser console has the detailed reason.";
  }
  if (code.includes("account-exists-with-different-credential")) {
    return "An account already exists with this email using a different sign-in method.";
  }
  const message = err instanceof Error ? err.message : "Please try again.";
  return message;
}

export function OAuthButtons({
  policiesAccepted = true,
  disabledReason,
  ...providers
}: Record<OAuthProviderId, boolean> & { policiesAccepted?: boolean; disabledReason?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<OAuthProviderId | null>(null);
  const visible = ORDER.filter((provider) => providers[provider]);

  if (visible.length === 0) {
    return (
      <div className="rounded-[4px] border border-dashed border-border bg-muted/30 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
        Social sign-in appears here once Firebase OAuth providers are configured for this deployment. Email sign-in
        works now.
      </div>
    );
  }

  async function start(provider: OAuthProviderId) {
    setPending(provider);
    try {
      const { signInWithOAuth } = await import("@/lib/auth/firebase-client");
      const idToken = await signInWithOAuth(provider);
      const res = await oauthSignInAction({ idToken, provider, policiesAccepted });
      if (!res.ok) {
        toast.error("Social sign-in failed", { description: res.error });
        return;
      }
      router.push(res.data?.redirectTo ?? "/app");
      router.refresh();
    } catch (err) {
      const detail = err as { code?: string; message?: string; customData?: unknown };
      console.error("[oauth] Firebase sign-in failed", {
        code: detail?.code,
        message: detail?.message,
        customData: detail?.customData,
      });
      toast.error("Social sign-in failed", { description: friendlyOAuthError(err) });
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-2">
      {visible.map((provider) => (
        <Button
          key={provider}
          type="button"
          variant="outline"
          onClick={() => start(provider)}
          disabled={pending !== null || !policiesAccepted}
          title={!policiesAccepted ? disabledReason : undefined}
        >
          {pending === provider ? <Loader2 className="animate-spin" /> : <ProviderMark provider={provider} />}
          {LABELS[provider]}
        </Button>
      ))}
      {!policiesAccepted && disabledReason && (
        <p className="text-center text-[11px] text-muted-foreground">{disabledReason}</p>
      )}
    </div>
  );
}

function ProviderMark({ provider }: { provider: OAuthProviderId }) {
  if (provider === "github") return <Github />;
  if (provider === "apple") {
    return (
      <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
        <path d="M16.36 12.65c.02 2.2 1.93 2.93 1.95 2.94-.02.05-.3 1.04-1.01 2.06-.61.89-1.24 1.78-2.24 1.8-.98.02-1.3-.58-2.42-.58-1.12 0-1.47.56-2.4.6-.96.03-1.69-.96-2.31-1.85-1.26-1.82-2.22-5.15-.93-7.4.64-1.11 1.79-1.82 3.04-1.84.95-.02 1.84.64 2.42.64.58 0 1.67-.79 2.81-.67.48.02 1.83.19 2.7 1.46-.07.04-1.61.94-1.59 2.8l-.02.04zM14.5 5.8c.51-.62.86-1.48.77-2.34-.74.03-1.64.5-2.17 1.11-.47.54-.89 1.42-.78 2.26.83.06 1.67-.42 2.18-1.03z" />
      </svg>
    );
  }
  if (provider === "twitter") {
    return (
      <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
        <path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.22-6.82-5.97 6.82H1.66l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23zm-1.16 17.52h1.83L7.01 4.13H5.05l12.03 15.64z" />
      </svg>
    );
  }
  return <GoogleMark />;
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
"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/ui/otp-input";

export function PasscodePrompt({
  title,
  description,
  submitLabel = "Unlock",
  onVerify,
  footer,
  autoFocus = true,
}: {
  title: string;
  description: React.ReactNode;
  submitLabel?: string;
  onVerify: (code: string) => Promise<{ ok: boolean; error?: string }>;
  footer?: React.ReactNode;
  autoFocus?: boolean;
}) {
  const [passcode, setPasscode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  async function submit(code = passcode) {
    if (pending || code.length !== 5) return;
    setError(null);
    setPending(true);
    try {
      const result = await onVerify(code);
      if (!result.ok) {
        setError(result.error ?? "That passcode is not correct.");
        setPasscode("");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <h1 className="mt-6 text-center text-[22px] font-semibold tracking-tight">{title}</h1>
      <p className="mt-1.5 text-center text-[12px] leading-relaxed text-muted-foreground">{description}</p>
      <div className="mt-5 flex justify-center">
        <OtpInput
          length={5}
          value={passcode}
          onChange={setPasscode}
          onComplete={(value) => void submit(value)}
          disabled={pending}
          autoFocus={autoFocus}
          label={title}
        />
      </div>
      {error && <p className="mt-3 text-center text-[12px] text-destructive">{error}</p>}
      <Button
        className="mt-5 w-full"
        onClick={() => void submit()}
        loading={pending}
        disabled={passcode.length !== 5}
      >
        {submitLabel}
      </Button>
      {footer}
    </>
  );
}

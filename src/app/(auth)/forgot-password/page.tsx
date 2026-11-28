import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { mailConfigured } from "@/lib/mail";

export const metadata: Metadata = {
  title: "Reset password",
  description: "Request a secure PaceUp password reset link.",
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm devHint={process.env.NODE_ENV === "development" && !mailConfigured() ? "dev" : null} />;
}

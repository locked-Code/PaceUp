"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitContactAction } from "@/server/actions/support";

const CATEGORIES = [
  { value: "general", label: "General question" },
  { value: "billing", label: "Billing or subscription" },
  { value: "storage", label: "Storage & media" },
  { value: "technical", label: "Technical issue" },
  { value: "privacy", label: "Privacy & data" },
  { value: "security", label: "Security report" },
] as const;

export function ContactForm({ defaultName = "", defaultEmail = "" }: { defaultName?: string; defaultEmail?: string }) {
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});

  function onSubmit(formData: FormData) {
    setErrors({});
    const payload = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      subject: String(formData.get("subject") ?? ""),
      category: String(formData.get("category") ?? "general"),
      message: String(formData.get("message") ?? ""),
    };
    startTransition(async () => {
      const res = await submitContactAction(payload as never);
      if (res.ok) {
        toast.success("Message sent", { description: res.message });
        const form = document.getElementById("contact-form") as HTMLFormElement | null;
        form?.reset();
      } else {
        const flat: Record<string, string> = {};
        for (const [key, value] of Object.entries(res.fieldErrors ?? {})) flat[key] = value[0] ?? "";
        setErrors(flat);
        toast.error("Message not sent", { description: res.error });
      }
    });
  }

  return (
    <form id="contact-form" action={onSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="name">Your name</Label>
          <Input id="name" name="name" defaultValue={defaultName} placeholder="Full name" autoComplete="name" />
          {errors.name && <p className="text-[11px] text-destructive">{errors.name}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            defaultValue={defaultEmail}
            placeholder="you@example.com"
            autoComplete="email"
          />
          {errors.email && <p className="text-[11px] text-destructive">{errors.email}</p>}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <div className="space-y-1.5">
          <Label htmlFor="subject">Subject</Label>
          <Input id="subject" name="subject" placeholder="How can we help?" maxLength={160} />
          {errors.subject && <p className="text-[11px] text-destructive">{errors.subject}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="category">Category</Label>
          <select
            id="category"
            name="category"
            defaultValue="general"
            className="flex h-9 w-full rounded-[4px] border border-input bg-background px-3 text-[13px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="message">Message</Label>
        <textarea
          id="message"
          name="message"
          rows={6}
          maxLength={5000}
          placeholder="Share the context, what you expected, and what happened. Never include passwords or API keys."
          className="w-full rounded-[4px] border border-input bg-background px-3 py-2 text-[13px] shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {errors.message && <p className="text-[11px] text-destructive">{errors.message}</p>}
      </div>
      <div className="flex items-center justify-between gap-4">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          We store your message to respond to you. See the{" "}
          <Link href="/legal/privacy" className="underline underline-offset-2">
            privacy notice
          </Link>
          .
        </p>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Send />}
          Send message
        </Button>
      </div>
    </form>
  );
}

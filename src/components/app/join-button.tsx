"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogIn, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { joinProjectAction } from "@/server/actions/join";

export function JoinButton({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  async function join() {
    setBusy(true);
    const result = await joinProjectAction(token);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Joined.");
    router.push(`/app/projects/${result.data!.projectId}`);
    router.refresh();
  }

  return (
    <Button size="lg" onClick={join} loading={busy} className="w-full sm:w-auto">
      <UserPlus /> Join Project
    </Button>
  );
}

export function JoinSignIn({ token }: { token: string }) {
  const next = `/join/${token}`;
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild size="lg">
        <a href={`/login?next=${encodeURIComponent(next)}`}>
          <LogIn /> Sign in to join
        </a>
      </Button>
    </div>
  );
}
"use client";

import * as React from "react";
import { usePresence } from "@/components/app/presence";
import { UserAvatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export function PresenceAvatar({
  userId,
  name,
  src,
  size = 32,
  className,
  textClassName,
}: {
  userId: string;
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
  textClassName?: string;
}) {
  const { online } = usePresence();
  const isOnline = online.has(userId);
  const dot = Math.max(8, Math.round(size * 0.32));

  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <UserAvatar name={name} src={src} size={size} textClassName={textClassName} />
      {isOnline && (
        <span
          role="img"
          aria-label="Online"
          title="Online"
          className="absolute bottom-0 right-0 rounded-full bg-emerald-500 ring-2 ring-card"
          style={{ width: dot, height: dot }}
        />
      )}
    </span>
  );
}
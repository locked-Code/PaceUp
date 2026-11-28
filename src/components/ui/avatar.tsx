"use client";

import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { cn, getInitialsColor, initials } from "@/lib/utils";

interface UserAvatarProps {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
  textClassName?: string;
}

export function UserAvatar({ name, src, size = 32, className, textClassName }: UserAvatarProps) {
  const color = getInitialsColor(name || "?");
  return (
    <AvatarPrimitive.Root
      className={cn(
        "relative flex shrink-0 overflow-hidden rounded-full border border-border/70 bg-muted",
        className
      )}
      style={{ width: size, height: size }}
    >
      {src ? <AvatarPrimitive.Image src={src} alt={name} className="aspect-square h-full w-full object-cover" /> : null}
      <AvatarPrimitive.Fallback
        className={cn("flex h-full w-full items-center justify-center font-semibold text-white", textClassName)}
        style={{ backgroundColor: color, fontSize: Math.max(9, Math.round(size * 0.36)) }}
        delayMs={src ? 300 : 0}
      >
        {initials(name)}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}

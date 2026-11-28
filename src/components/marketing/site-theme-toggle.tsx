"use client";

import * as React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type Mode = "light" | "dark" | "system";

function readMode(): Mode {
  if (typeof document === "undefined") return "system";
  if (document.documentElement.classList.contains("theme-dark")) return "dark";
  if (document.documentElement.classList.contains("theme-light")) return "light";
  return "system";
}

function persistCookies(mode: Mode) {
  const maxAge = 60 * 60 * 24 * 365;
  document.cookie = `paceup_theme=${mode}; path=/; max-age=${maxAge}; samesite=lax`;
}

export function SiteThemeToggle({ className }: { className?: string }) {
  const [mode, setMode] = React.useState<Mode>("system");

  React.useEffect(() => {
    setMode(readMode());
  }, []);

  function apply(next: Mode) {
    setMode(next);
    const root = document.documentElement;
    root.classList.remove("theme-light", "theme-dark", "theme-system");
    root.classList.add(`theme-${next}`);
    persistCookies(next);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("text-muted-foreground", className)}
          aria-label="Change color theme"
        >
          {mode === "dark" ? <Moon /> : mode === "light" ? <Sun /> : <Monitor />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        <DropdownMenuItem onClick={() => apply("light")}>
          <Sun /> Light
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => apply("dark")}>
          <Moon /> Dark
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => apply("system")}>
          <Monitor /> System
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

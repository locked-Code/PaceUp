"use client";

import * as React from "react";
import { Circle, CloudMoon, Monitor, Moon, Palette, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { THEME_MODES } from "@/lib/constants";
import type { ThemeMode } from "@/lib/types";
import { useTheme } from "@/components/theme/theme-provider";
import { cn } from "@/lib/utils";

const ICONS: Record<ThemeMode, React.ComponentType<{ className?: string }>> = {
  light: Sun,
  dark: Moon,
  midnight: CloudMoon,
  black: Circle,
  graphite: Palette,
  system: Monitor,
};

export function SiteThemeToggle({ className }: { className?: string }) {
  const { mode, setMode } = useTheme();
  const Icon = ICONS[mode] ?? Monitor;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("text-muted-foreground", className)}
          aria-label="Change color theme"
        >
          <Icon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {THEME_MODES.map((item) => {
          const ItemIcon = ICONS[item.id];
          return (
            <DropdownMenuItem key={item.id} onClick={() => setMode(item.id)}>
              <ItemIcon /> {item.label}
              {mode === item.id && <span className="ml-auto text-[10px] text-primary">active</span>}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
"use client";

import * as React from "react";
import { Check, Globe } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const LANGUAGES: { value: "en" | "fr"; label: string }[] = [
  { value: "en", label: "English" },
  { value: "fr", label: "Français" },
];

export function LanguageMenu({ className }: { className?: string }) {
  const { locale, t, setLocale } = useLocale();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "grid size-8 place-items-center rounded-[4px] border border-border text-muted-foreground hover:bg-muted",
            className
          )}
          aria-label={t("shell.language")}
          title={t("shell.language")}
        >
          <Globe className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>{t("shell.language")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {LANGUAGES.map((language) => (
          <DropdownMenuItem key={language.value} onSelect={() => setLocale(language.value)}>
            <span className="flex-1">{language.label}</span>
            {locale === language.value && <Check className="size-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

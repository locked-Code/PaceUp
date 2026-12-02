"use client";

import * as React from "react";
import Link from "next/link";
import { Menu } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetClose } from "@/components/ui/sheet";
import { SiteThemeToggle } from "@/components/marketing/site-theme-toggle";
import { CurrencySelect } from "@/components/currency/currency-select";
import { PublicSearch } from "@/components/marketing/public-search";
import type { PublicSearchEntry } from "@/lib/public-search";

const NAV = [
  { href: "/#how", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#ai", label: "AI" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteHeader({ user, searchIndex }: { user: { name: string } | null; searchIndex: PublicSearchEntry[] }) {
  const [open, setOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/70 glass">
      <div className="section-shell flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Logo size={28} priority />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-[3px] px-2.5 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1.5">
          <PublicSearch index={searchIndex} />
          <CurrencySelect className="hidden sm:inline-flex" />
          <SiteThemeToggle className="hidden sm:inline-flex" />
          <div className="hidden items-center gap-1.5 sm:flex">
            {user ? (
              <Button asChild size="sm">
                <Link href="/app">Open console</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/login">Log in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/register">Get started</Link>
                </Button>
              </>
            )}
          </div>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="sm:hidden" aria-label="Open menu">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="p-0">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <div className="border-b border-border p-5">
                <Logo size={30} />
              </div>
              <nav className="flex flex-1 flex-col gap-1 p-4" aria-label="Mobile navigation">
                {NAV.map((item) => (
                  <SheetClose asChild key={item.href}>
                    <Link
                      href={item.href}
                      className="rounded-[4px] px-3 py-2.5 text-sm font-medium text-foreground/90 hover:bg-muted"
                    >
                      {item.label}
                    </Link>
                  </SheetClose>
                ))}
                <div className="my-3 h-px bg-border" />
                {user ? (
                  <SheetClose asChild>
                    <Button asChild>
                      <Link href="/app">Open console</Link>
                    </Button>
                  </SheetClose>
                ) : (
                  <>
                    <SheetClose asChild>
                      <Link
                        href="/login"
                        className="rounded-[4px] px-3 py-2.5 text-sm font-medium hover:bg-muted"
                      >
                        Log in
                      </Link>
                    </SheetClose>
                    <SheetClose asChild>
                      <Button asChild className="mt-2">
                        <Link href="/register">Get started free</Link>
                      </Button>
                    </SheetClose>
                  </>
                )}
                <div className="mt-3 flex items-center justify-between rounded-[4px] border border-border px-3 py-2">
                  <span className="text-xs text-muted-foreground">Currency</span>
                  <CurrencySelect align="end" />
                </div>
                <div className="mt-2 flex items-center justify-between rounded-[4px] border border-border px-3 py-2">
                  <span className="text-xs text-muted-foreground">Appearance</span>
                  <SiteThemeToggle />
                </div>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { DocSection } from "@/lib/docs";

export function DocNav({ sections }: { sections: DocSection[] }) {
  const pathname = usePathname();
  return (
    <nav className="sticky top-24 space-y-1" aria-label="Documentation sections">
      <Link
        href="/docs"
        className={cn(
          "block rounded-[4px] px-2.5 py-1.5 text-[12px] font-medium",
          pathname === "/docs" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        Overview
      </Link>
      {sections.map((section) => {
        const href = `/docs/${section.slug}`;
        return (
          <Link
            key={section.slug}
            href={href}
            className={cn(
              "block rounded-[4px] px-2.5 py-1.5 text-[12px] font-medium",
              pathname === href ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {section.title}
          </Link>
        );
      })}
    </nav>
  );
}
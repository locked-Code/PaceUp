"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/app/admin", label: "Overview", exact: true },
  { href: "/app/admin/users", label: "Users" },
  { href: "/app/admin/audit", label: "Audit log" },
  { href: "/app/admin/pricing", label: "Pricing & margin" },
  { href: "/app/admin/settings", label: "Platform settings" },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="no-scrollbar flex gap-1 overflow-x-auto rounded-[4px] border border-border bg-muted/60 p-0.5">
      {ITEMS.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "whitespace-nowrap rounded-[3px] px-3 py-1.5 text-[13px] font-medium transition-colors",
              active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

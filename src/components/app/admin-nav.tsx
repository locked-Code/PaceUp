"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_PAGES, type AdminPageAccess } from "@/lib/admin-pages";
import { cn } from "@/lib/utils";

export function AdminNav({
  superAdmin,
  pages,
}: {
  superAdmin: boolean;
  pages: AdminPageAccess;
}) {
  const pathname = usePathname();
  const items = ADMIN_PAGES.filter((item) => {
    if ("superOnly" in item && item.superOnly) return superAdmin;
    return superAdmin || Boolean(pages[item.key]);
  });
  return (
    <nav className="no-scrollbar flex gap-1 overflow-x-auto rounded-[4px] border border-border bg-muted/60 p-0.5">
      {items.map((item) => {
        const active = item.href === "/app/admin" ? pathname === item.href : pathname.startsWith(item.href);
        const viewOnly = !superAdmin && pages[item.key] === "view";
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-1.5 whitespace-nowrap rounded-[3px] px-3 py-1.5 text-[13px] font-medium transition-colors",
              active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <span>{item.label}</span>
            {viewOnly && (
              <span className="rounded-[3px] bg-muted px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                view
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

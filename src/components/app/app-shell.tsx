"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Briefcase,
  CalendarDays,
  ChevronsLeft,
  ChevronsRight,
  CreditCard,
  FolderKanban,
  HardDrive,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Settings,
  Shield,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { UserRole } from "@/lib/types";
import { logoutAction } from "@/server/actions/auth";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SiteThemeToggle } from "@/components/marketing/site-theme-toggle";
import { LiveRefresh } from "@/components/app/live-refresh";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  role: UserRole;
  planName?: string;
}

const MAIN_NAV = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/app/tasks", label: "My tasks", icon: ListTodo },
  { href: "/app/projects", label: "Projects", icon: FolderKanban },
  { href: "/app/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/app/messages", label: "Messages", icon: MessageSquare },
];

const WORKSPACE_NAV = [
  { href: "/app/storage", label: "Files & storage", icon: HardDrive },
  { href: "/app/ai", label: "AI assistant", icon: Sparkles },
  { href: "/app/portfolio", label: "Portfolio", icon: Briefcase },
  { href: "/app/billing", label: "Billing", icon: CreditCard },
];

const ACCOUNT_NAV = [
  { href: "/app/notifications", label: "Notifications", icon: Bell },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavSection({
  label,
  items,
  collapsed,
  pathname,
  onNavigate,
}: {
  label: string;
  items: { href: string; label: string; icon: React.ComponentType<{ className?: string }>; exact?: boolean }[];
  collapsed: boolean;
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="space-y-1">
      {!collapsed && <p className="px-2 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">{label}</p>}
      {items.map((item) => {
        const active = isActive(pathname, item.href, item.exact);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex h-9 items-center gap-2.5 rounded-[4px] px-2.5 text-[13px] font-medium transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
              collapsed && "justify-center px-0"
            )}
          >
            <Icon className="size-4 shrink-0" />
            {!collapsed && <span className="truncate">{item.label}</span>}
            {active && !collapsed && <span className="ml-auto size-1.5 rounded-full bg-primary" />}
          </Link>
        );
      })}
    </div>
  );
}

function NavList({
  pathname,
  role,
  collapsed,
  onNavigate,
}: {
  pathname: string;
  role: UserRole;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
      <NavSection label="Workspace" items={MAIN_NAV} collapsed={collapsed} pathname={pathname} onNavigate={onNavigate} />
      <NavSection label="Insight & billing" items={WORKSPACE_NAV} collapsed={collapsed} pathname={pathname} onNavigate={onNavigate} />
      <NavSection label="Account" items={ACCOUNT_NAV} collapsed={collapsed} pathname={pathname} onNavigate={onNavigate} />
      {role === "admin" && (
        <NavSection
          label="Administration"
          items={[{ href: "/app/admin", label: "Super admin", icon: Shield }]}
          collapsed={collapsed}
          pathname={pathname}
          onNavigate={onNavigate}
        />
      )}
    </nav>
  );
}

export function AppShell({
  user,
  unread,
  children,
}: {
  user: ShellUser;
  unread: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem("paceup_sidebar") === "collapsed");
    } catch {
      /* storage may be blocked */
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("paceup_sidebar", next ? "collapsed" : "expanded");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  const sidebarWidth = collapsed ? 68 : 248;

  return (
    <div className="min-h-dvh bg-background">
      <React.Suspense fallback={null}>
        <LiveRefresh />
      </React.Suspense>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-[4px] focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <aside
        className="fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border bg-card/70 backdrop-blur-sm lg:flex"
        style={{ width: sidebarWidth, transition: "width 160ms ease" }}
        aria-label="Primary navigation"
      >
        <div className={cn("flex h-14 items-center border-b border-border px-3", collapsed ? "justify-center" : "justify-between")}>
          <Logo showWordmark={!collapsed} href="/app" size={28} />
        </div>
        <NavList pathname={pathname} role={user.role} collapsed={collapsed} />
        <div className="border-t border-border p-2">
          <button
            type="button"
            onClick={toggleCollapsed}
            className="flex h-8 w-full items-center justify-center gap-2 rounded-[4px] text-[12px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      <div style={{ transition: "padding-left 160ms ease" }} className={cn("flex min-h-dvh flex-col pl-0", collapsed ? "lg:pl-[68px]" : "lg:pl-[248px]")}>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur sm:px-5">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu />
            </Button>
            <SheetContent side="left" className="w-[280px] p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="flex h-14 items-center border-b border-border px-4">
                <Logo href="/app" size={28} />
              </div>
              <NavList
                pathname={pathname}
                role={user.role}
                collapsed={false}
                onNavigate={() => setMobileOpen(false)}
              />
            </SheetContent>
          </Sheet>

          <form action="/app/search" className="hidden min-w-0 flex-1 sm:block sm:max-w-md">
            <label htmlFor="global-search" className="sr-only">
              Search projects and tasks
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="global-search"
                name="q"
                placeholder="Search projects, tasks, people…"
                className="h-9 pl-8"
                autoComplete="off"
              />
            </div>
          </form>

          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="icon" asChild className="relative" aria-label="Notifications">
              <Link href="/app/notifications">
                <Bell />
                {unread > 0 && (
                  <span className="absolute right-1 top-1 flex min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-destructive-foreground">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </Link>
            </Button>
            <SiteThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="ml-1 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Account menu"
                >
                  <UserAvatar name={user.name} src={user.avatarUrl} size={30} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="normal-case tracking-normal">
                  <span className="block truncate text-[13px] font-semibold text-foreground">{user.name}</span>
                  <span className="block truncate text-[11px] font-normal text-muted-foreground">{user.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href={`/app/profile/${user.id}`}>
                    <UserRound /> My profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/app/settings">
                    <Settings /> Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/app/billing">
                    <CreditCard /> Plan & billing
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <form action={logoutAction}>
                  <button
                    type="submit"
                    className="flex w-full cursor-pointer select-none items-center gap-2 rounded-[3px] px-2 py-1.5 text-left text-[13px] text-destructive outline-none transition-colors hover:bg-destructive/10"
                  >
                    <LogOut className="size-4" /> Sign out
                  </button>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:py-8">
          {children}
        </main>

        <footer className="border-t border-border px-4 py-3 text-[11px] text-muted-foreground sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span>
              Signed in as {user.name} · {user.planName ?? "Free"} plan
            </span>
            <span className="flex items-center gap-3">
              <Link href="/legal/privacy" className="hover:text-foreground">
                Privacy
              </Link>
              <Link href="/legal/terms" className="hover:text-foreground">
                Terms
              </Link>
              <Link href="/legal/security" className="hover:text-foreground">
                Security
              </Link>
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

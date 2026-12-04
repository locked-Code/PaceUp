"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Briefcase,
  CalendarDays,
  ChevronsLeft,
  ClipboardList,
  ChevronsRight,
  CreditCard,
  FolderKanban,
  HardDrive,
  LayoutDashboard,
  ListChecks,
  ListTodo,
  LogOut,
  Menu,
  MessageSquare,
  ScrollText,
  Settings,
  Shield,
  Sparkles,
  Star,
  UserRound,
} from "lucide-react";
import type { UserRole } from "@/lib/types";
import { logoutAction } from "@/server/actions/auth";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { PresenceAvatar } from "@/components/app/presence-avatar";
import { PresenceProvider } from "@/components/app/presence";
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
import { CurrencySelect } from "@/components/currency/currency-select";
import { NavClock } from "@/components/system/nav-clock";
import { AssistantPanel } from "@/components/app/assistant-panel";
import { DeviceAccessMenu } from "@/components/app/device-access-menu";
import { HistoryNav } from "@/components/app/history-nav";
import { GlobalCodeBox } from "@/components/app/global-code-box";
import { QuickSearch } from "@/components/app/quick-search";
import { LiveRefresh } from "@/components/app/live-refresh";
import { useLocale } from "@/components/providers/locale-provider";
import { navKey } from "@/lib/i18n";
import { LanguageMenu } from "@/components/app/language-menu";
import { OfflineSyncManager } from "@/components/app/offline-sync-manager";
import { ActionLogger } from "@/components/app/action-logger";
import { PasscodeGate } from "@/components/app/passcode-gate";
import { ScopePasscodeGate } from "@/components/app/scope-passcode-gate";
import { BookOpen, Building2, GraduationCap } from "lucide-react";
import type { PasscodeScope } from "@/lib/types";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  role: UserRole;
  planName?: string;
  orgId?: string | null;
  institution?: boolean;
  supervision?: boolean;
  adminArea?: boolean;
}

const MAIN_NAV = [
  { href: "/app", label: "Console", icon: LayoutDashboard, exact: true },
  { href: "/app/tasks", label: "My tasks", icon: ListTodo },
  { href: "/app/todos", label: "My to-dos", icon: ListChecks },
  { href: "/app/projects", label: "Projects", icon: FolderKanban },
  { href: "/app/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/app/messages", label: "Messages", icon: MessageSquare },
];

const WORKSPACE_NAV = [
  { href: "/app/storage", label: "Files & storage", icon: HardDrive },
  { href: "/app/ai", label: "AI assistant", icon: Sparkles },
  { href: "/app/questionnaires", label: "Questionnaires", icon: ClipboardList },
  { href: "/app/portfolio", label: "Portfolio", icon: Briefcase },
  { href: "/app/billing", label: "Billing", icon: CreditCard },
  { href: "/app/logs", label: "Activity log", icon: ScrollText },
  { href: "/docs", label: "Documentation", icon: BookOpen },
];

const ACCOUNT_NAV = [
  { href: "/app/notifications", label: "Notifications", icon: Bell },
  { href: "/app/feedback", label: "Feedback & surveys", icon: Star },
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
  badges,
  onNavigate,
}: {
  label: string;
  items: { href: string; label: string; icon: React.ComponentType<{ className?: string }>; exact?: boolean }[];
  collapsed: boolean;
  pathname: string;
  badges?: Record<string, number>;
  onNavigate?: () => void;
}) {
  return (
    <div className="space-y-1">
      {!collapsed && <p className="px-2 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">{label}</p>}
      {items.map((item) => {
        const active = isActive(pathname, item.href, item.exact);
        const badge = badges?.[item.href] ?? 0;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex h-9 items-center gap-2.5 rounded-[4px] px-2.5 text-[13px] font-medium transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
              collapsed && "justify-center px-0"
            )}
          >
            <Icon className="size-4 shrink-0" />
            {!collapsed && <span className="truncate">{item.label}</span>}
            {badge > 0 && !collapsed && (
              <span className="ml-auto rounded-full bg-primary px-1.5 text-[10px] font-semibold leading-4 text-primary-foreground">
                {badge > 99 ? "99+" : badge}
              </span>
            )}
            {badge > 0 && collapsed && (
              <span className="absolute right-1 top-1 size-1.5 rounded-full bg-primary" />
            )}
            {active && !collapsed && badge === 0 && <span className="ml-auto size-1.5 rounded-full bg-primary" />}
          </Link>
        );
      })}
    </div>
  );
}

function NavList({
  pathname,
  orgId,
  institution,
  supervision,
  adminArea,
  collapsed,
  messageUnread = 0,
  onNavigate,
}: {
  pathname: string;
  orgId?: string | null;
  institution?: boolean;
  supervision?: boolean;
  adminArea?: boolean;
  collapsed: boolean;
  messageUnread?: number;
  onNavigate?: () => void;
}) {
  const { t } = useLocale();
  const label = (href: string, fallback: string) => {
    const key = navKey(href);
    return key ? t(key) : fallback;
  };
  const mainItems = MAIN_NAV.map((item) => ({ ...item, label: label(item.href, item.label) }));
  const workspaceItems = WORKSPACE_NAV.map((item) => ({ ...item, label: label(item.href, item.label) }));
  const accountItems = ACCOUNT_NAV.map((item) => ({ ...item, label: label(item.href, item.label) }));
  const badges: Record<string, number> = messageUnread > 0 ? { "/app/messages": messageUnread } : {};
  return (
    <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
      <NavSection
        label="Workspace"
        items={mainItems}
        collapsed={collapsed}
        pathname={pathname}
        badges={badges}
        onNavigate={onNavigate}
      />
      {orgId && (
        <NavSection
          label="Organization"
          items={[
            { href: "/app/organization", label: label("/app/organization", "Org console"), icon: Building2 },
            ...(institution
              ? [
                  { href: "/app/institution", label: label("/app/institution", "Institution"), icon: GraduationCap },
                  { href: "/app/exams", label: label("/app/exams", "Exams"), icon: ClipboardList },
                ]
              : []),
          ]}
          collapsed={collapsed}
          pathname={pathname}
          onNavigate={onNavigate}
        />
      )}
      <NavSection
        label="Insight & billing"
        items={[
          ...workspaceItems,
          ...(!orgId ? [{ href: "/app/institution", label: label("/app/institution", "Institution plan"), icon: GraduationCap }] : []),
          ...(supervision ? [{ href: "/app/supervision", label: label("/app/supervision", "Supervision"), icon: GraduationCap }] : []),
        ]}
        collapsed={collapsed}
        pathname={pathname}
        onNavigate={onNavigate}
      />
      <NavSection label={t("nav.account")} items={accountItems} collapsed={collapsed} pathname={pathname} onNavigate={onNavigate} />
      {adminArea && (
        <NavSection
          label="Administration"
          items={[{ href: "/app/admin", label: label("/app/admin", "Dashboard"), icon: Shield }]}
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
  messageUnread = 0,
  hasPasscode,
  passcodeScopes,
  passcodeRequired = true,
  trialDaysLeft,
  assistant,
  testUnlock = false,
  children,
}: {
  user: ShellUser;
  unread: number;
  messageUnread?: number;
  hasPasscode: boolean;
  passcodeScopes?: PasscodeScope[];
  passcodeRequired?: boolean;
  trialDaysLeft: number;
  assistant: { aiConfigured: boolean; aiEnabled: boolean; aiUsed: number; aiLimit: number };
  testUnlock?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const scopes = passcodeScopes?.length ? passcodeScopes : (["app"] as PasscodeScope[]);
  const sectionGate: {
    scope: Exclude<PasscodeScope, "app">;
    title: string;
    description: string;
  } | null = !hasPasscode
    ? null
    : pathname.startsWith("/app/billing") && (scopes.includes("billing") || scopes.includes("billingActions"))
      ? {
          scope: "billing",
          title: "Enter your passcode",
          description: "Billing is protected. Enter your 5-digit passcode to view plans, invoices and payment settings.",
        }
      : pathname.startsWith("/app/tasks") && scopes.includes("tasks")
        ? {
            scope: "tasks",
            title: "Enter your passcode",
            description: "Task lists are protected. Enter your 5-digit passcode to continue.",
          }
        : pathname.startsWith("/app/projects") && scopes.includes("projects")
          ? {
              scope: "projects",
              title: "Enter your passcode",
              description: "Project workspaces are protected. Enter your 5-digit passcode to continue.",
            }
          : null;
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
    <PresenceProvider currentUserId={user.id}>
      <div className="min-h-dvh bg-background">
      <React.Suspense fallback={null}>
        <LiveRefresh currentUserId={user.id} />
      </React.Suspense>
      <React.Suspense fallback={null}>
        <OfflineSyncManager />
      </React.Suspense>
      <React.Suspense fallback={null}>
        <ActionLogger />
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
        <NavList pathname={pathname} orgId={user.orgId} institution={user.institution} supervision={user.supervision} adminArea={user.adminArea} collapsed={collapsed} messageUnread={messageUnread} />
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
                orgId={user.orgId}
                institution={user.institution}
                supervision={user.supervision}
                adminArea={user.adminArea}
                collapsed={false}
                messageUnread={messageUnread}
                onNavigate={() => setMobileOpen(false)}
              />
            </SheetContent>
          </Sheet>

          <HistoryNav className="hidden lg:flex" />
          <QuickSearch className="min-w-0 flex-1 sm:max-w-md" />

          <div className="ml-auto flex items-center gap-1">
            <NavClock className="mr-1 hidden lg:inline-flex" />
            <CurrencySelect className="hidden md:inline-flex" />
            <LanguageMenu />
            <CurrencySelect compact className="md:hidden" />
            <GlobalCodeBox />
            <DeviceAccessMenu />
            <AssistantPanel initialUnread={unread} {...assistant} />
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
                  <PresenceAvatar userId={user.id} name={user.name} src={user.avatarUrl} size={30} />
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
          {testUnlock ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-[12px] text-amber-900 dark:text-amber-200">
              <span className="font-medium">
                Test mode · every premium feature and limit is unlocked (TEST_UNLOCK_ALL=true). No payment is recorded
                and billing figures stay real. Turn this off before launch.
              </span>
              <Link href="/app/billing" className="font-semibold underline">
                View plans
              </Link>
            </div>
          ) : trialDaysLeft > 0 ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-[12px]">
              <span className="font-medium text-foreground">
                Free trial · {trialDaysLeft} {trialDaysLeft === 1 ? "day" : "days"} left · 3 project creations in total
              </span>
              <Link href="/app/billing" className="font-semibold text-primary hover:underline">
                Choose a paid plan
              </Link>
            </div>
          ) : user.planName === "Free" ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-border bg-muted/40 px-3.5 py-2.5 text-[12px]">
              <span className="font-medium text-foreground">Free plan · 2 projects · 20 MB storage</span>
              <Link href="/app/billing" className="font-semibold text-primary hover:underline">
                Upgrade anytime
              </Link>
            </div>
          ) : null}
          <PasscodeGate hasPasscode={hasPasscode} scopes={scopes} required={passcodeRequired}>
            <ScopePasscodeGate
              scope={sectionGate?.scope ?? "billing"}
              title={sectionGate?.title ?? "Enter your passcode"}
              description={sectionGate?.description ?? ""}
              enabled={Boolean(sectionGate) && passcodeRequired}
            >
              {children}
            </ScopePasscodeGate>
          </PasscodeGate>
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
    </PresenceProvider>
  );
}

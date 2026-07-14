"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  LayoutDashboard,
  Settings,
  Building2,
  CreditCard,
  Ticket,
  Shield,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/app/(dashboard)/components/SidebarContext";
import { Button } from "@/components/ui/button";
import { SYSTEM_NAME } from "@/lib/branding";

const navigation = [
  {
    name: "Overview",
    href: "/platform",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    name: "Registration",
    href: "/platform/registration",
    icon: SlidersHorizontal,
    exact: false,
  },
  {
    name: "Tenants",
    href: "/platform/tenants",
    icon: Building2,
    exact: false,
  },
  {
    name: "Plans",
    href: "/platform/plans",
    icon: CreditCard,
    exact: false,
  },
  {
    name: "Coupons",
    href: "/platform/coupons",
    icon: Ticket,
    exact: false,
  },
  {
    name: "Settings",
    href: "/platform/settings",
    icon: Settings,
    exact: false,
  },
];

export function PlatformSidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { isCollapsed, isMobileOpen, toggleSidebar, closeMobile } =
    useSidebar();
  const [platformName, setPlatformName] = useState(SYSTEM_NAME);

  useEffect(() => {
    fetch("/api/register")
      .then((r) => r.json())
      .then((data) => {
        if (data.platformName) setPlatformName(data.platformName);
      })
      .catch(() => {});
  }, []);

  return (
    <>
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={closeMobile}
        />
      )}

      <aside
        className={cn(
          "fixed lg:sticky top-0 left-0 z-50 flex h-screen flex-col overflow-x-hidden bg-sidebar text-sidebar-foreground border-r border-sidebar-border transition-all duration-300 ease-in-out",
          isCollapsed ? "w-16 lg:w-16" : "w-64 lg:w-64",
          isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div
          className={cn(
            "flex h-16 min-w-0 items-center border-b border-sidebar-border transition-all duration-300",
            isCollapsed ? "justify-center px-0" : "justify-between px-4 sm:px-6"
          )}
        >
          <div
            className={cn(
              "flex min-w-0 items-center gap-2 transition-all duration-300",
              isCollapsed ? "w-0 opacity-0" : "w-auto min-w-0 flex-1 opacity-100"
            )}
          >
            <Shield className="h-6 w-6 text-primary flex-shrink-0" />
            <span className="truncate text-base font-semibold text-primary sm:text-lg">
              {platformName}
            </span>
          </div>
          <div className="flex min-w-0 shrink-0 items-center gap-2">
            {isMobileOpen && (
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden text-sidebar-foreground hover:bg-foreground/5 hover:text-sidebar-foreground"
                onClick={closeMobile}
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="hidden lg:flex text-sidebar-foreground hover:bg-foreground/5 hover:text-sidebar-foreground"
              onClick={toggleSidebar}
              title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {isCollapsed ? (
                <ChevronRight className="h-5 w-5" />
              ) : (
                <ChevronLeft className="h-5 w-5" />
              )}
            </Button>
          </div>
        </div>

        {!isCollapsed && (
          <div className="border-b border-sidebar-border px-4 py-2">
            <p className="text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-primary">
              Platform admin
            </p>
            <p className="truncate text-xs text-sidebar-muted">
              {session?.user?.name ?? session?.user?.email}
            </p>
          </div>
        )}

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4 min-h-0 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {navigation.map((item) => {
            const isActive = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => {
                  if (window.innerWidth < 1024) closeMobile();
                }}
                className={cn(
                  "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition-colors sm:text-sm",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                    : "text-sidebar-muted hover:bg-foreground/5 hover:text-sidebar-foreground"
                )}
                title={isCollapsed ? item.name : undefined}
              >
                <item.icon className="h-5 w-5 flex-shrink-0" />
                <span
                  className={cn(
                    "transition-all duration-300 whitespace-nowrap",
                    isCollapsed
                      ? "w-0 opacity-0 overflow-hidden"
                      : "w-auto opacity-100"
                  )}
                >
                  {item.name}
                </span>
                {isCollapsed && (
                  <div className="absolute left-full ml-2 px-2 py-1 text-xs rounded-md opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50 pointer-events-none bg-popover text-popover-foreground border border-border shadow-md sm:text-sm">
                    {item.name}
                  </div>
                )}
              </Link>
            );
          })}
        </nav>

        <div
          className={cn(
            "shrink-0 border-t border-sidebar-border bg-sidebar",
            isCollapsed ? "py-2.5" : "p-3 pb-4"
          )}
        >
          {isCollapsed ? (
            <div className="flex justify-center" aria-hidden>
              <div className="h-9 w-1 rounded-full bg-gradient-to-b from-primary via-primary/75 to-primary/25 shadow-[0_0_14px_rgba(249,115,22,0.35)]" />
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-xl border border-border/80 bg-card/50 px-3 py-3 shadow-sm dark:border-white/10 dark:bg-white/[0.04] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
              <div
                className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-primary/25 blur-2xl"
                aria-hidden
              />
              <div className="relative flex gap-3">
                <div
                  className="mt-0.5 h-10 w-1 shrink-0 rounded-full bg-gradient-to-b from-primary to-primary/55"
                  aria-hidden
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-primary">
                    Control center
                  </p>
                  <p className="text-xs leading-relaxed text-sidebar-muted">
                    Manage tenants, billing, and registration flows.
                  </p>
                  <p className="truncate pt-0.5 text-[0.625rem] text-sidebar-muted/70">
                    © {new Date().getFullYear()} Platform
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

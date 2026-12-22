"use client";

import { Search, LogOut,Menu,ChevronsLeft, ChevronsRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { signOutClearingBranch } from "@/lib/auth-client";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { SubscriptionEndBanner } from "@/components/subscription/SubscriptionEndBanner";
import { useSidebar } from "./SidebarContext";
import { BranchSwitcher } from "@/components/branch/BranchSwitcher";

export function Navbar() {
  const { isCollapsed, toggleSidebar, toggleMobile } = useSidebar();

  return (
    <header className="sticky top-0 z-30 flex h-14 print:hidden items-center gap-3 border-b border-sidebar-border bg-sidebar px-3 sm:px-4 text-sidebar-foreground">
      <div className="flex flex-1 items-center gap-2 sm:gap-4">
        {/* Mobile menu button */}
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden text-sidebar-foreground hover:bg-foreground/5 hover:text-sidebar-foreground"
          onClick={toggleMobile}
          aria-label="Toggle menu"
        >
          <Menu className="h-5 w-5" />
        </Button>

        {/* Desktop sidebar toggle */}
        <Button
          variant="ghost"
          size="icon"
          className="hidden lg:flex text-sidebar-foreground hover:bg-foreground/5 hover:text-sidebar-foreground"
          onClick={toggleSidebar}
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isCollapsed ? (
            <ChevronsRight className="h-5 w-5" />
          ) : (
            <ChevronsLeft className="h-5 w-5" />
          )}
        </Button>

        {/* Search bar — hidden on very small screens to keep action icons visible */}
        <div className="relative hidden min-w-0 flex-1 max-w-md sm:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search"
            className="h-9 pl-9 text-sm w-full border-border/60 bg-background text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:ring-primary dark:border-border dark:bg-card dark:text-card-foreground dark:placeholder:text-muted-foreground"
          />
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-4">
        <BranchSwitcher />
        <SubscriptionEndBanner />
        <ThemeToggle className="text-sidebar-foreground hover:bg-foreground/5" />
        <NotificationBell apiPath="/api/notifications" />
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full text-sidebar-foreground hover:bg-foreground/5 hover:text-sidebar-foreground"
          onClick={() => signOutClearingBranch()}
          title="Sign out"
        >
          <LogOut className="h-5 w-5" />
        </Button>
      </div>
    </header>
  );
}


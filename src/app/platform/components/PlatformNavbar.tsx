"use client";

import { Search, LogOut, Menu, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useSession } from "next-auth/react";
import { signOutClearingBranch } from "@/lib/auth-client";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { useSidebar } from "@/app/(dashboard)/components/SidebarContext";
import { Badge } from "@/components/ui/badge";

export function PlatformNavbar() {
  const { isCollapsed, toggleSidebar, toggleMobile } = useSidebar();
  const { data: session } = useSession();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-sidebar-border bg-sidebar px-4 sm:px-6 text-sidebar-foreground">
      <div className="flex flex-1 items-center gap-2 sm:gap-4">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden text-sidebar-foreground hover:bg-foreground/5 hover:text-sidebar-foreground"
          onClick={toggleMobile}
          aria-label="Toggle menu"
        >
          <Menu className="h-5 w-5" />
        </Button>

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

        <div className="relative hidden min-w-0 flex-1 max-w-md sm:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search platform..."
            className="pl-9 w-full border-border/60 bg-background text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:ring-primary dark:border-border dark:bg-card dark:text-card-foreground dark:placeholder:text-muted-foreground"
          />
        </div>

        <Badge variant="secondary" className="hidden sm:inline-flex shrink-0">
          Platform admin
        </Badge>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-4">
        {session?.user?.name && (
          <span className="hidden md:inline text-sm text-sidebar-muted truncate max-w-[140px]">
            {session.user.name}
          </span>
        )}
        <ThemeToggle className="text-sidebar-foreground hover:bg-foreground/5" />
        <NotificationBell apiPath="/api/platform/notifications" />
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full text-sidebar-foreground hover:bg-foreground/5 hover:text-sidebar-foreground"
          onClick={() => signOutClearingBranch({ callbackUrl: "/login" })}
          title="Sign out"
        >
          <LogOut className="h-5 w-5" />
        </Button>
      </div>
    </header>
  );
}

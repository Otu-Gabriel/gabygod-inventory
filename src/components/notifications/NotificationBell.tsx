"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CheckCheck,
  Info,
  Loader2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { AppNotification, NotificationSeverity } from "@/lib/notifications/types";

const POLL_MS = 120_000;

function severityIcon(severity: NotificationSeverity) {
  switch (severity) {
    case "critical":
      return AlertCircle;
    case "warning":
      return AlertTriangle;
    default:
      return Info;
  }
}

function severityStyles(severity: NotificationSeverity) {
  switch (severity) {
    case "critical":
      return "text-destructive bg-destructive/10";
    case "warning":
      return "text-amber-600 bg-amber-500/10 dark:text-amber-400";
    default:
      return "text-primary bg-primary/10";
  }
}

function formatRelativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

interface NotificationBellProps {
  apiPath: "/api/notifications" | "/api/platform/notifications";
  className?: string;
}

export function NotificationBell({ apiPath, className }: NotificationBellProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dismissing, setDismissing] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch(apiPath, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // ignore polling errors
    } finally {
      setLoading(false);
    }
  }, [apiPath]);

  useEffect(() => {
    load();

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void load();
    }, POLL_MS);

    const onVisibility = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [load]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const dismiss = async (keys: string[]) => {
    if (keys.length === 0) return;
    setDismissing(true);
    try {
      await fetch(apiPath, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keys }),
      });
      await load();
    } finally {
      setDismissing(false);
    }
  };

  const dismissAll = () => {
    dismiss(notifications.filter((n) => n.dismissible).map((n) => n.id));
  };

  const handleOpenItem = (item: AppNotification) => {
    if (item.href) {
      setOpen(false);
      router.push(item.href);
    }
    if (item.dismissible) {
      dismiss([item.id]);
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "relative shrink-0 text-sidebar-foreground hover:bg-foreground/5 hover:text-sidebar-foreground",
            className
          )}
          aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[min(100vw-2rem,22rem)] p-0 shadow-lg"
        sideOffset={8}
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Notifications</p>
            <p className="text-xs text-muted-foreground">
              {unreadCount === 0
                ? "You're all caught up"
                : `${unreadCount} item${unreadCount === 1 ? "" : "s"} need attention`}
            </p>
          </div>
          {notifications.some((n) => n.dismissible) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1 text-xs"
              disabled={dismissing}
              onClick={dismissAll}
            >
              {dismissing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              Clear
            </Button>
          )}
        </div>

        <div className="max-h-[min(24rem,60vh)] overflow-y-auto">
          {loading && notifications.length === 0 ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <Bell className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
              <p className="text-sm font-medium">No notifications</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Alerts for billing, inventory, and activity will appear here.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {notifications.map((item) => {
                const Icon = severityIcon(item.severity);
                return (
                  <li key={item.id}>
                    <div className="group flex gap-3 px-4 py-3 transition-colors hover:bg-muted/50">
                      <div
                        className={cn(
                          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                          severityStyles(item.severity)
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => handleOpenItem(item)}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium leading-snug">
                            {item.title}
                          </p>
                          <span className="shrink-0 text-[10px] text-muted-foreground">
                            {formatRelativeTime(item.at)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                          {item.message}
                        </p>
                        <span className="mt-1.5 inline-block text-[10px] font-medium uppercase tracking-wide text-muted-foreground/80">
                          {item.category}
                        </span>
                      </button>
                      {item.dismissible && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                          aria-label="Dismiss"
                          disabled={dismissing}
                          onClick={() => dismiss([item.id])}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {apiPath === "/api/notifications" && (
          <div className="border-t px-4 py-2.5">
            <Link
              href="/settings"
              className="text-xs font-medium text-primary hover:underline"
              onClick={() => setOpen(false)}
            >
              Subscription & billing settings
            </Link>
          </div>
        )}
        {apiPath === "/api/platform/notifications" && (
          <div className="border-t px-4 py-2.5">
            <Link
              href="/platform/tenants"
              className="text-xs font-medium text-primary hover:underline"
              onClick={() => setOpen(false)}
            >
              Manage tenants
            </Link>
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

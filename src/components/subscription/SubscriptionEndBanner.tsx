"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";

interface SubscriptionStatusResponse {
  subscriptionStatus: string;
  subscriptionEndsAt: string | null;
  trialEndsAt: string | null;
  endLabel: string;
  daysRemaining: number | null;
  planName: string | null;
  isFreeTier: boolean;
}

function formatEndDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function SubscriptionEndBanner() {
  const [info, setInfo] = useState<SubscriptionStatusResponse | null>(null);

  useEffect(() => {
    fetch("/api/billing/status")
      .then((r) => (r.ok ? r.json() : null))
      .then(setInfo)
      .catch(() => setInfo(null));
  }, []);

  if (!info) return null;

  const endDate = info.subscriptionEndsAt ?? info.trialEndsAt;

  if (info.isFreeTier && !endDate) {
    return (
      <Link
        href="/settings"
        className="hidden items-center gap-1.5 rounded-md border border-border/60 bg-background/80 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
      >
        <CalendarClock className="h-3.5 w-3.5 shrink-0" />
        <span>Free tier · No expiry</span>
      </Link>
    );
  }

  if (!endDate) return null;

  const days = info.daysRemaining;
  const isUrgent =
    days != null &&
    days <= 7 &&
    info.subscriptionStatus !== "EXPIRED" &&
    info.subscriptionStatus !== "CANCELLED";
  const isOverdue =
    info.subscriptionStatus === "PAST_DUE" ||
    info.subscriptionStatus === "EXPIRED" ||
    info.subscriptionStatus === "CANCELLED" ||
    (days != null && days < 0);

  return (
    <Link
      href="/settings"
      className={cn(
        "hidden items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors sm:inline-flex",
        isOverdue
          ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15"
          : isUrgent
            ? "border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
            : "border-border/60 bg-background/80 text-muted-foreground hover:text-foreground"
      )}
      title="View subscription details"
    >
      <CalendarClock className="h-3.5 w-3.5 shrink-0" />
      <span className="whitespace-nowrap">
        {info.endLabel}: {formatEndDate(endDate)}
        {days != null && days >= 0 && days <= 30 && (
          <span className="ml-1 opacity-80">({days}d)</span>
        )}
      </span>
    </Link>
  );
}

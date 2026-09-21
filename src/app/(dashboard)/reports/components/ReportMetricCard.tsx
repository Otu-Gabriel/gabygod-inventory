"use client";

import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import {
  dashboardKpiCardHeaderClass,
  dashboardKpiCardTitleClass,
  dashboardKpiValueClass,
  dashboardKpiIconClass,
} from "@/lib/dashboard-card";

export const reportMetricValueClass = cn(
  dashboardKpiValueClass,
  "break-all text-xs sm:text-sm"
);

interface ReportMetricCardProps {
  title: string;
  /** Short helper text under the value (e.g. what the metric measures). */
  description?: string;
  icon: LucideIcon;
  /** Background + text color for the icon tile (e.g. bg-primary/15 text-primary) */
  iconClassName: string;
  className?: string;
  children: ReactNode;
}

/**
 * Summary tile for report tabs — title + trailing icon tile, body slots for value/subcopy.
 */
export function ReportMetricCard({
  title,
  description,
  icon: Icon,
  iconClassName,
  className,
  children,
}: ReportMetricCardProps) {
  return (
    <Card className={cn("flex h-full min-w-0 flex-col bg-card", className)}>
      <CardHeader className={cn(dashboardKpiCardHeaderClass, "gap-1 pb-1")}>
        <CardTitle
          className={cn(
            dashboardKpiCardTitleClass,
            "min-w-0 flex-1 leading-tight line-clamp-2"
          )}
        >
          {title}
        </CardTitle>
        <div
          className={cn(
            "flex shrink-0 items-center justify-center rounded-md",
            dashboardKpiIconClass,
            iconClassName
          )}
        >
          <Icon className="h-3 w-3" aria-hidden />
        </div>
      </CardHeader>
      <CardContent className="px-2.5 pb-2.5 pt-0">
        {children}
        {description ? (
          <p className="mt-1 text-[0.6rem] leading-snug text-muted-foreground sm:text-[0.65rem]">
            {description}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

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

export const reportMetricValueClass = dashboardKpiValueClass;

interface ReportMetricCardProps {
  title: string;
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
  icon: Icon,
  iconClassName,
  className,
  children,
}: ReportMetricCardProps) {
  return (
    <Card className={cn("bg-card", className)}>
      <CardHeader className={cn(dashboardKpiCardHeaderClass, "pb-1")}>
        <CardTitle className={dashboardKpiCardTitleClass}>{title}</CardTitle>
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
      <CardContent className="px-2.5 pb-2.5 pt-0">{children}</CardContent>
    </Card>
  );
}

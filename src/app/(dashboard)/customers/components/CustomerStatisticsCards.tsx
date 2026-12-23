"use client";

import { useState, useEffect, useCallback, type ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrency } from "@/hooks/useCurrency";
import { Users, UserPlus, TrendingUp, CreditCard, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  dashboardKpiCardClass,
  dashboardKpiCardContentClass,
  dashboardKpiCardHeaderClass,
  dashboardKpiCardTitleClass,
  dashboardKpiValueClass,
  dashboardKpiIconClass,
  dashboardKpiGridClass,
} from "@/lib/dashboard-card";
import { StatCardsSkeleton } from "@/components/ui/table-skeletons";
import { appendActiveBranchId } from "@/lib/branch-fetch-params";
import { useActiveBranchChangedRefetch } from "@/hooks/useActiveBranchChangedRefetch";

interface Statistics {
  totalCustomers: number;
  activeCustomers: number;
  newCustomersThisMonth: number;
  topCustomers: Array<{
    id: string;
    name: string;
    totalSpent: number;
    totalSales: number;
  }>;
  customersWithPendingPayments: number;
}

export function CustomerStatisticsCards({ branchId = "" }: { branchId?: string }) {
  const formatCurrency = useCurrency();
  const [stats, setStats] = useState<Statistics | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStatistics = useCallback(
    async (options?: { useCookieOnly?: boolean }) => {
      if (!branchId) return;
      try {
        setLoading(true);
        const params = new URLSearchParams();
        appendActiveBranchId(params, branchId, options);
        const response = await fetch(
          `/api/customers/statistics?${params.toString()}`
        );
        if (response.ok) {
          setStats(await response.json());
        }
      } catch (error) {
        console.error("Error fetching customer statistics:", error);
      } finally {
        setLoading(false);
      }
    },
    [branchId]
  );

  useEffect(() => {
    if (!branchId) return;
    void fetchStatistics();
  }, [branchId, fetchStatistics]);

  useActiveBranchChangedRefetch(fetchStatistics);

  if (loading) {
    return <StatCardsSkeleton count={4} />;
  }

  if (!stats) return null;

  const iconWrap = (Icon: LucideIcon, tone: string) => (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md",
        dashboardKpiIconClass,
        tone
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
    </div>
  );

  return (
    <div className={dashboardKpiGridClass}>
      <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
        <CardHeader className={dashboardKpiCardHeaderClass}>
          <CardTitle className={cn(dashboardKpiCardTitleClass, "min-w-0 flex-1 line-clamp-2 leading-tight")}>
            Total Customers
          </CardTitle>
          {iconWrap(
            Users,
            "bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary"
          )}
        </CardHeader>
        <CardContent className={dashboardKpiCardContentClass}>
          <div className={dashboardKpiValueClass}>
            {stats.totalCustomers}
          </div>
          <p className="mt-1 text-[0.625rem] font-medium text-muted-foreground sm:text-[0.6875rem]">
            {stats.activeCustomers} active
          </p>
        </CardContent>
      </Card>

      <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
        <CardHeader className={dashboardKpiCardHeaderClass}>
          <CardTitle className={cn(dashboardKpiCardTitleClass, "min-w-0 flex-1 line-clamp-2 leading-tight")}>
            New This Month
          </CardTitle>
          {iconWrap(
            UserPlus,
            "bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300"
          )}
        </CardHeader>
        <CardContent className={dashboardKpiCardContentClass}>
          <div className={dashboardKpiValueClass}>
            {stats.newCustomersThisMonth}
          </div>
          <p className="mt-1 text-[0.625rem] font-medium text-muted-foreground sm:text-[0.6875rem]">
            New customers added
          </p>
        </CardContent>
      </Card>

      <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
        <CardHeader className={dashboardKpiCardHeaderClass}>
          <CardTitle className={cn(dashboardKpiCardTitleClass, "min-w-0 flex-1 line-clamp-2 leading-tight")}>
            Top Customer
          </CardTitle>
          {iconWrap(
            TrendingUp,
            "bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300"
          )}
        </CardHeader>
        <CardContent className={dashboardKpiCardContentClass}>
          {stats.topCustomers.length > 0 ? (
            <>
              <div className={dashboardKpiValueClass}>
                {stats.topCustomers[0].name}
              </div>
              <p className="mt-1 text-[0.625rem] font-medium text-muted-foreground sm:text-[0.6875rem]">
                {formatCurrency(stats.topCustomers[0].totalSpent)} lifetime value
              </p>
            </>
          ) : (
            <>
              <div className={dashboardKpiValueClass}>
                -
              </div>
              <p className="mt-1 text-[0.625rem] font-medium text-muted-foreground sm:text-[0.6875rem]">
                No data
              </p>
            </>
          )}
        </CardContent>
      </Card>

      <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
        <CardHeader className={dashboardKpiCardHeaderClass}>
          <CardTitle className={cn(dashboardKpiCardTitleClass, "min-w-0 flex-1 line-clamp-2 leading-tight")}>
            Pending Payments
          </CardTitle>
          {iconWrap(
            CreditCard,
            "bg-violet-500/15 text-violet-700 dark:bg-violet-500/25 dark:text-violet-300"
          )}
        </CardHeader>
        <CardContent className={dashboardKpiCardContentClass}>
          <div className={dashboardKpiValueClass}>
            {stats.customersWithPendingPayments}
          </div>
          <p className="mt-1 text-[0.625rem] font-medium text-muted-foreground sm:text-[0.6875rem]">
            Customers with installments
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
"use client";

import {
  useState,
  useEffect,
  useImperativeHandle,
  forwardRef,
  useCallback,
  type ReactNode,
} from "react";
import { appendActiveBranchId } from "@/lib/branch-fetch-params";
import { useActiveBranchChangedRefetch } from "@/hooks/useActiveBranchChangedRefetch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrency } from "@/hooks/useCurrency";
import { Banknote, CalendarDays, Hash, Tag } from "lucide-react";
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
import { formatExpenseCategoryLabel } from "@/lib/expenses";

interface Statistics {
  todayTotal: number;
  todayCount: number;
  monthTotal: number;
  monthCount: number;
  topCategory: { category: string; amount: number } | null;
}

export interface ExpenseStatisticsCardsRef {
  refresh: () => void;
}

export const ExpenseStatisticsCards = forwardRef<
  ExpenseStatisticsCardsRef,
  { branchId?: string }
>(function ExpenseStatisticsCards({ branchId = "" }, ref) {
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
          const qs = params.toString();
          const response = await fetch(
            qs ? `/api/expenses/statistics?${qs}` : "/api/expenses/statistics"
          );
          if (response.ok) {
            setStats(await response.json());
          }
        } catch (error) {
          console.error("Error fetching expense statistics:", error);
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

    useImperativeHandle(ref, () => ({
      refresh: () => void fetchStatistics(),
    }));

    if (loading) {
      return <StatCardsSkeleton count={4} />;
    }

    if (!stats) return null;

    const iconTile = (icon: ReactNode, className: string) => (
      <div
        className={cn(
          "flex shrink-0 items-center justify-center rounded-md",
          dashboardKpiIconClass,
          className
        )}
      >
        {icon}
      </div>
    );

    return (
      <div className={dashboardKpiGridClass}>
        <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle
              className={cn(
                dashboardKpiCardTitleClass,
                "min-w-0 flex-1 line-clamp-2 leading-tight"
              )}
            >
              Today
            </CardTitle>
            {iconTile(
              <CalendarDays className="h-4 w-4" aria-hidden />,
              "bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300"
            )}
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={dashboardKpiValueClass}>
              {formatCurrency(stats.todayTotal)}
            </div>
            <p className="mt-1 text-[0.625rem] font-medium text-muted-foreground sm:text-[0.6875rem]">
              {stats.todayCount} expense{stats.todayCount === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>

        <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle
              className={cn(
                dashboardKpiCardTitleClass,
                "min-w-0 flex-1 line-clamp-2 leading-tight"
              )}
            >
              This month
            </CardTitle>
            {iconTile(
              <Banknote className="h-4 w-4" aria-hidden />,
              "bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300"
            )}
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={dashboardKpiValueClass}>
              {formatCurrency(stats.monthTotal)}
            </div>
            <p className="mt-1 text-[0.625rem] font-medium text-muted-foreground sm:text-[0.6875rem]">
              Operating costs so far
            </p>
          </CardContent>
        </Card>

        <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle
              className={cn(
                dashboardKpiCardTitleClass,
                "min-w-0 flex-1 line-clamp-2 leading-tight"
              )}
            >
              Entries this month
            </CardTitle>
            {iconTile(
              <Hash className="h-4 w-4" aria-hidden />,
              "bg-violet-500/15 text-violet-700 dark:bg-violet-500/25 dark:text-violet-300"
            )}
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={dashboardKpiValueClass}>{stats.monthCount}</div>
            <p className="mt-1 text-[0.625rem] font-medium text-muted-foreground sm:text-[0.6875rem]">
              Recorded this month
            </p>
          </CardContent>
        </Card>

        <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle
              className={cn(
                dashboardKpiCardTitleClass,
                "min-w-0 flex-1 line-clamp-2 leading-tight"
              )}
            >
              Top category
            </CardTitle>
            {iconTile(
              <Tag className="h-4 w-4" aria-hidden />,
              "bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary"
            )}
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            {stats.topCategory ? (
              <>
                <div className={dashboardKpiValueClass}>
                  {formatExpenseCategoryLabel(stats.topCategory.category)}
                </div>
                <p className="mt-1 text-[0.625rem] font-medium text-muted-foreground sm:text-[0.6875rem]">
                  {formatCurrency(stats.topCategory.amount)} this month
                </p>
              </>
            ) : (
              <>
                <div className={dashboardKpiValueClass}>-</div>
                <p className="mt-1 text-[0.625rem] font-medium text-muted-foreground sm:text-[0.6875rem]">
                  No expenses this month
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }
);

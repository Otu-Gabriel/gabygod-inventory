"use client";

import {
  useState,
  useEffect,
  useImperativeHandle,
  forwardRef,
  type ReactNode,
} from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrency } from "@/hooks/useCurrency";
import { DollarSign, Calendar, TrendingUp, Package } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  dashboardKpiCardClass,
  dashboardKpiCardContentClass,
  dashboardKpiCardHeaderClass,
  dashboardKpiCardTitleClass,
  dashboardKpiValueClass,
  dashboardKpiSubtextClass,
  dashboardKpiIconClass,
  dashboardKpiGridClass,
} from "@/lib/dashboard-card";
import { StatCardsSkeleton } from "@/components/ui/table-skeletons";

interface Statistics {
  today: { total: number; count: number };
  week: { total: number; count: number };
  month: { total: number; count: number };
  bestSellingProduct: { name: string; quantity: number; revenue: number };
}

export interface SalesStatisticsCardsRef {
  refresh: () => void;
}

export const SalesStatisticsCards = forwardRef<SalesStatisticsCardsRef>((props, ref) => {
  const formatCurrency = useCurrency();
  const [stats, setStats] = useState<Statistics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStatistics();
  }, []);

  const fetchStatistics = async () => {
    try {
      const response = await fetch("/api/sales/statistics");
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error("Error fetching statistics:", error);
    } finally {
      setLoading(false);
    }
  };

  useImperativeHandle(ref, () => ({
    refresh: fetchStatistics,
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
          <CardTitle className={cn(dashboardKpiCardTitleClass, "min-w-0 flex-1 line-clamp-2 leading-tight")}>
            Today&apos;s Sales
          </CardTitle>
          {iconTile(
            <Calendar className="h-4 w-4" />,
            "bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary"
          )}
        </CardHeader>
        <CardContent className={dashboardKpiCardContentClass}>
          <div className={dashboardKpiValueClass}>
            {formatCurrency(stats.today.total)}
          </div>
          <p className={cn(dashboardKpiSubtextClass, "text-primary")}>
            {stats.today.count} {stats.today.count === 1 ? "sale" : "sales"}
          </p>
        </CardContent>
      </Card>

      <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
        <CardHeader className={dashboardKpiCardHeaderClass}>
          <CardTitle className={cn(dashboardKpiCardTitleClass, "min-w-0 flex-1 line-clamp-2 leading-tight")}>This Week</CardTitle>
          {iconTile(
            <TrendingUp className="h-4 w-4" />,
            "bg-sky-500/15 text-sky-600 dark:bg-sky-500/25 dark:text-sky-300"
          )}
        </CardHeader>
        <CardContent className={dashboardKpiCardContentClass}>
          <div className={dashboardKpiValueClass}>
            {formatCurrency(stats.week.total)}
          </div>
          <p className={cn(dashboardKpiSubtextClass, "text-primary")}>
            {stats.week.count} {stats.week.count === 1 ? "sale" : "sales"}
          </p>
        </CardContent>
      </Card>

      <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
        <CardHeader className={dashboardKpiCardHeaderClass}>
          <CardTitle className={cn(dashboardKpiCardTitleClass, "min-w-0 flex-1 line-clamp-2 leading-tight")}>This Month</CardTitle>
          {iconTile(
            <DollarSign className="h-4 w-4" />,
            "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
          )}
        </CardHeader>
        <CardContent className={dashboardKpiCardContentClass}>
          <div className={dashboardKpiValueClass}>
            {formatCurrency(stats.month.total)}
          </div>
          <p className={cn(dashboardKpiSubtextClass, "text-primary")}>
            {stats.month.count} {stats.month.count === 1 ? "sale" : "sales"}
          </p>
        </CardContent>
      </Card>

      <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
        <CardHeader className={dashboardKpiCardHeaderClass}>
          <CardTitle className={cn(dashboardKpiCardTitleClass, "min-w-0 flex-1 line-clamp-2 leading-tight")}>
            Best Selling Product
          </CardTitle>
          {iconTile(
            <Package className="h-4 w-4" />,
            "bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300"
          )}
        </CardHeader>
        <CardContent className={dashboardKpiCardContentClass}>
          <div className="text-base font-bold leading-snug text-foreground sm:text-lg">
            {stats.bestSellingProduct.name}
          </div>
          <p className={cn(dashboardKpiSubtextClass, "text-primary")}>
            {stats.bestSellingProduct.quantity} units sold
          </p>
          <p className="text-xs font-medium text-primary">
            {formatCurrency(stats.bestSellingProduct.revenue)} revenue
          </p>
        </CardContent>
      </Card>
    </div>
  );
});

SalesStatisticsCards.displayName = "SalesStatisticsCards";
"use client";

import {
  useState,
  useEffect,
  useImperativeHandle,
  forwardRef,
  useRef,
  type ReactNode,
} from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrency } from "@/hooks/useCurrency";
import { Users, DollarSign, Wallet, Clock } from "lucide-react";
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

interface Statistics {
  customersOnInstallment: number;
  activePlans: number;
  totalPlans: number;
  totalAmountToBePaid: number;
  amountPaid: number;
  amountReceivable: number;
}

export interface InstallmentStatisticsCardsRef {
  refresh: () => void;
}

export const InstallmentStatisticsCards = forwardRef<
  InstallmentStatisticsCardsRef,
  { branchId?: string; initialStatistics?: Statistics | null }
>(({ branchId, initialStatistics }, ref) => {
    const formatCurrency = useCurrency();
    const [stats, setStats] = useState<Statistics | null>(
      initialStatistics ?? null
    );
    const [loading, setLoading] = useState(!initialStatistics);
    const skipSeededFetch = useRef(Boolean(initialStatistics));
    const seededBranchRef = useRef(branchId ?? "");

    const fetchStatistics = async () => {
      if (!branchId) return;
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (branchId) params.set("branchId", branchId);
        const response = await fetch(
          `/api/installments/statistics?${params.toString()}`
        );
        if (response.ok) {
          const data = await response.json();
          setStats(data);
        }
      } catch (error) {
        console.error("Error fetching installment statistics:", error);
      } finally {
        setLoading(false);
      }
    };

    useEffect(() => {
      if (!branchId) return;
      if (skipSeededFetch.current && branchId === seededBranchRef.current) {
        skipSeededFetch.current = false;
        return;
      }
      if (branchId !== seededBranchRef.current) {
        seededBranchRef.current = branchId;
      }
      void fetchStatistics();
    }, [branchId]);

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
              Customers on Installment
            </CardTitle>
            {iconTile(
              <Users className="h-4 w-4" aria-hidden />,
              "bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary"
            )}
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={dashboardKpiValueClass}>
              {stats.customersOnInstallment}
            </div>
            <p className="mt-1 text-xs font-medium text-primary">
              {stats.activePlans} active{" "}
              {stats.activePlans === 1 ? "plan" : "plans"}
            </p>
          </CardContent>
        </Card>

        <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle className={cn(dashboardKpiCardTitleClass, "min-w-0 flex-1 line-clamp-2 leading-tight")}>
              Total Installment Sales
            </CardTitle>
            {iconTile(
              <DollarSign className="h-4 w-4" aria-hidden />,
              "bg-sky-500/15 text-sky-600 dark:bg-sky-500/25 dark:text-sky-300"
            )}
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={dashboardKpiValueClass}>
              {formatCurrency(stats.totalAmountToBePaid)}
            </div>
            <p className="mt-1 text-xs font-medium text-primary">
              {stats.totalPlans} total{" "}
              {stats.totalPlans === 1 ? "plan" : "plans"}
            </p>
          </CardContent>
        </Card>

        <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle className={cn(dashboardKpiCardTitleClass, "min-w-0 flex-1 line-clamp-2 leading-tight")}>
              Amount Received
            </CardTitle>
            {iconTile(
              <Wallet className="h-4 w-4" aria-hidden />,
              "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
            )}
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={cn(dashboardKpiValueClass, "text-emerald-600 dark:text-emerald-400")}>
              {formatCurrency(stats.amountPaid)}
            </div>
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              Down payments and installments received
            </p>
          </CardContent>
        </Card>

        <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle className={cn(dashboardKpiCardTitleClass, "min-w-0 flex-1 line-clamp-2 leading-tight")}>
              Amount Receivable
            </CardTitle>
            {iconTile(
              <Clock className="h-4 w-4" aria-hidden />,
              "bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300"
            )}
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={cn(dashboardKpiValueClass, "text-amber-600 dark:text-amber-400")}>
              {formatCurrency(stats.amountReceivable)}
            </div>
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              Outstanding balance remaining
            </p>
          </CardContent>
        </Card>
      </div>
    );
});

InstallmentStatisticsCards.displayName = "InstallmentStatisticsCards";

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
import {
  Calendar,
  ShoppingBag,
  ArrowLeftRight,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  dashboardKpiCardClass,
  dashboardKpiCardTitleClass,
  dashboardKpiSubtextClass,
  dashboardKpiIconClass,
} from "@/lib/dashboard-card";
import { DashboardDrawerStatsSkeleton } from "@/components/ui/table-skeletons";
import { formatSaleNumberShort } from "@/lib/sale-number";
import { CashDrawerCard } from "@/components/charts/cash-drawer-card";
import type { DrawerCashSummary } from "@/lib/cash-drawer";
import { toast } from "sonner";
import type { BranchScope } from "@/lib/branch-scope";

interface SaleSummary {
  id: string;
  saleNumber: string;
  customerName: string;
  totalAmount: number;
  saleDate: string;
}

interface Statistics {
  today: {
    total: number;
    count: number;
    fullPaymentOrders?: number;
    installmentOrders?: number;
  };
  drawerCash?: DrawerCashSummary | null;
  firstSale: SaleSummary | null;
  lastSale: SaleSummary | null;
  canSeeProfit: boolean;
  todayProfit?: number;
}

export interface SalesStatisticsCardsRef {
  refresh: () => void;
}

interface SalesStatisticsCardsProps {
  branchId?: string;
  onFocusSale?: (saleId: string) => void;
  onBranchScopeChange?: (scope: BranchScope) => void;
}

function formatSaleTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function salesStatsGridClass(hasProfit: boolean) {
  return cn(
    "grid min-w-0 grid-cols-2 gap-1.5 md:grid-cols-4 md:grid-rows-2",
    hasProfit
      ? "[grid-template-areas:'rev_orders'_'first_profit'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'first_profit_drawer_drawer']"
      : "[grid-template-areas:'rev_orders'_'first_first'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'first_first_drawer_drawer']",
  );
}

const salesKpiCardClass = cn(dashboardKpiCardClass, "min-h-0");
const salesKpiHeaderClass =
  "flex flex-row items-center justify-between space-y-0 px-2 pb-0 pt-1.5";
const salesKpiContentClass = "px-2 pb-1.5 pt-0";
const salesKpiValueClass =
  "text-xs font-bold tabular-nums tracking-tight text-foreground sm:text-sm";
const salesKpiIconClass = "h-5 w-5";

export const SalesStatisticsCards = forwardRef<
  SalesStatisticsCardsRef,
  SalesStatisticsCardsProps
>(function SalesStatisticsCards(
  { branchId, onFocusSale, onBranchScopeChange },
  ref
) {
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
        qs ? `/api/sales/statistics?${qs}` : "/api/sales/statistics"
      );
      const data = await response.json();
      if (!response.ok) {
        toast.error(
          typeof data?.error === "string" && data.error.trim()
            ? data.error
            : "Failed to load sales statistics"
        );
        return;
      }
      setStats(data);
      if (data.branchScope) {
        onBranchScopeChange?.(data.branchScope);
      }
    } catch (error) {
      console.error("Error fetching statistics:", error);
    } finally {
      setLoading(false);
    }
  },
  [branchId, onBranchScopeChange]);

  useEffect(() => {
    if (!branchId) return;
    void fetchStatistics();
  }, [branchId, fetchStatistics]);

  useActiveBranchChangedRefetch(fetchStatistics);

  useImperativeHandle(ref, () => ({
    refresh: () => void fetchStatistics(),
  }));

  const iconTile = (icon: ReactNode, className: string) => (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md",
        dashboardKpiIconClass,
        salesKpiIconClass,
        className,
      )}
    >
      {icon}
    </div>
  );

  if (loading) {
    return <DashboardDrawerStatsSkeleton hasProfit />;
  }

  if (!stats) return null;

  const fullPaymentOrders = Number(stats.today.fullPaymentOrders ?? 0);
  const installmentOrders = Number(stats.today.installmentOrders ?? 0);
  const drawerCash = stats.drawerCash ?? null;

  return (
    <div className={salesStatsGridClass(stats.canSeeProfit)}>
      <Card className={cn(salesKpiCardClass, "min-w-0 [grid-area:rev]")}>
        <CardHeader className={salesKpiHeaderClass}>
          <CardTitle
            className={cn(
              dashboardKpiCardTitleClass,
              "min-w-0 flex-1 line-clamp-2 leading-tight",
            )}
          >
            Today&apos;s sales
          </CardTitle>
          {iconTile(
            <Calendar className="h-3 w-3" />,
            "bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary",
          )}
        </CardHeader>
        <CardContent className={salesKpiContentClass}>
          <div className={salesKpiValueClass}>
            {formatCurrency(stats.today.total)}
          </div>
          <p className={cn(dashboardKpiSubtextClass, "text-muted-foreground")}>
            Contract totals, not cash received
          </p>
        </CardContent>
      </Card>

      <Card className={cn(salesKpiCardClass, "min-w-0 [grid-area:orders]")}>
        <CardHeader className={salesKpiHeaderClass}>
          <CardTitle
            className={cn(
              dashboardKpiCardTitleClass,
              "min-w-0 flex-1 line-clamp-2 leading-tight",
            )}
          >
            Orders today
          </CardTitle>
          {iconTile(
            <ShoppingBag className="h-3 w-3" />,
            "bg-sky-500/15 text-sky-600 dark:bg-sky-500/25 dark:text-sky-300",
          )}
        </CardHeader>
        <CardContent className={salesKpiContentClass}>
          <div className={salesKpiValueClass}>{stats.today.count}</div>
          <p className={cn(dashboardKpiSubtextClass, "text-muted-foreground")}>
            Full payment {fullPaymentOrders.toLocaleString()} · Installment{" "}
            {installmentOrders.toLocaleString()}
          </p>
        </CardContent>
      </Card>

      <CashDrawerCard
        className="[grid-area:drawer]"
        title="Cash received today"
        compact
        fullPayments={drawerCash?.fullPayments ?? 0}
        installmentSales={drawerCash?.installmentSales ?? 0}
        duesCollected={drawerCash?.duesCollected ?? 0}
        methods={drawerCash?.methods ?? []}
        showInstallmentSources={Boolean(drawerCash?.includeInstallments)}
        emptyLabel="No collections today"
      />

      <Card className={cn(salesKpiCardClass, "min-w-0 [grid-area:first]")}>
        <CardHeader className={salesKpiHeaderClass}>
          <CardTitle
            className={cn(
              dashboardKpiCardTitleClass,
              "min-w-0 flex-1 line-clamp-2 leading-tight",
            )}
          >
            First & last sale
          </CardTitle>
          {iconTile(
            <ArrowLeftRight className="h-3 w-3" />,
            "bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300",
          )}
        </CardHeader>
        <CardContent className={salesKpiContentClass}>
          {!stats.firstSale ? (
            <p
              className={cn(dashboardKpiSubtextClass, "text-muted-foreground")}
            >
              No sales yet today
            </p>
          ) : (
            <div className="space-y-0.5">
              <SaleJumpRow
                label="First"
                sale={stats.firstSale}
                formatCurrency={formatCurrency}
                onClick={() => onFocusSale?.(stats.firstSale!.id)}
              />
              {stats.lastSale && stats.lastSale.id !== stats.firstSale.id ? (
                <SaleJumpRow
                  label="Last"
                  sale={stats.lastSale}
                  formatCurrency={formatCurrency}
                  onClick={() => onFocusSale?.(stats.lastSale!.id)}
                />
              ) : stats.lastSale ? (
                <p
                  className={cn(
                    dashboardKpiSubtextClass,
                    "text-muted-foreground",
                  )}
                >
                  Only one sale so far
                </p>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      {stats.canSeeProfit ? (
        <Card className={cn(salesKpiCardClass, "min-w-0 [grid-area:profit]")}>
          <CardHeader className={salesKpiHeaderClass}>
            <CardTitle
              className={cn(
                dashboardKpiCardTitleClass,
                "min-w-0 flex-1 line-clamp-2 leading-tight",
              )}
            >
              Today&apos;s profit
            </CardTitle>
            {iconTile(
              <TrendingUp className="h-3 w-3" />,
              "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300",
            )}
          </CardHeader>
          <CardContent className={salesKpiContentClass}>
            <div className={salesKpiValueClass}>
              {formatCurrency(stats.todayProfit ?? 0)}
            </div>
            <p
              className={cn(dashboardKpiSubtextClass, "text-muted-foreground")}
            >
              Gross profit for today
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
});

function SaleJumpRow({
  label,
  sale,
  formatCurrency,
  onClick,
}: {
  label: string;
  sale: SaleSummary;
  formatCurrency: (value: number) => string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-md px-1 py-0 text-left transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.6rem] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <span className="text-[0.6rem] tabular-nums text-muted-foreground">
          {formatSaleTime(sale.saleDate)}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-[0.7rem] font-semibold text-foreground">
          {formatSaleNumberShort(sale.saleNumber)}
        </span>
        <span className="shrink-0 text-[0.7rem] font-semibold tabular-nums">
          {formatCurrency(sale.totalAmount)}
        </span>
      </div>
    </button>
  );
}

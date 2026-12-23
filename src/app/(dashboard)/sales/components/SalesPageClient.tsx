"use client";

import { useRef, useState, useCallback, useMemo } from "react";
import { useBranchScope } from "@/hooks/useBranchScope";
import { SalesTable, SalesTableRef } from "./SalesTable";
import { AddSaleModal } from "./AddSaleModal";
import { SalesStatisticsCards, SalesStatisticsCardsRef } from "./SalesStatisticsCards";
import { Filters } from "./Filters";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import {
  dashboardPageHeaderClass,
  dashboardPageHeaderActionsClass,
} from "@/lib/dashboard-card";
import type { BranchScope } from "@/lib/branch-scope";

interface SalesPageClientProps {
  canCreate: boolean;
  branchScope?: BranchScope;
  initialActiveBranchId?: string;
}

export function SalesPageClient({
  canCreate,
  branchScope,
  initialActiveBranchId = "",
}: SalesPageClientProps) {
  const resolvedBranchScope = useMemo(
    () =>
      branchScope ?? {
        mode: "branch" as const,
        branchId: initialActiveBranchId,
      },
    [branchScope, initialActiveBranchId]
  );
  const scope = useBranchScope({
    branchScope: resolvedBranchScope,
    activeBranchId: initialActiveBranchId,
  });
  const salesTableRef = useRef<SalesTableRef>(null);
  const statisticsCardsRef = useRef<SalesStatisticsCardsRef>(null);
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    productId: "",
  });
  const [consolidatedView, setConsolidatedView] = useState(
    scope.branchScope.mode === "all"
  );

  const handleBranchScopeChange = useCallback((scope: BranchScope) => {
    setConsolidatedView(scope.mode === "all");
  }, []);

  const handleSaleCreated = () => {
    salesTableRef.current?.refresh();
    statisticsCardsRef.current?.refresh();
  };

  const handleSaleChanged = () => {
    statisticsCardsRef.current?.refresh();
  };

  const handleFilterChange = useCallback((newFilters: {
    search: string;
    status: string;
    productId: string;
  }) => {
    setFilters(newFilters);
  }, []);

  return (
    <div className="space-y-4">
      <div className={dashboardPageHeaderClass}>
        <div className="min-w-0">
          <h1 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
            Sales
          </h1>
          <p className="text-[0.65rem] text-muted-foreground sm:text-xs">
            Manage and track all sales transactions
          </p>
        </div>
        {canCreate && (
          <div className={dashboardPageHeaderActionsClass}>
          <AddSaleModal onSaleCreated={handleSaleCreated}>
            <Button className="w-full sm:w-auto">
              <Plus className="mr-2 h-4 w-4" />
              Record Sale
            </Button>
          </AddSaleModal>
          </div>
        )}
      </div>
      {consolidatedView ? (
        <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
          <strong className="font-medium text-foreground">Consolidated view</strong>
          {" — "}
          Today&apos;s KPIs and the sales list include all branches. Choose a
          single branch in the navbar to record a new sale for that location.
        </p>
      ) : null}
      <SalesStatisticsCards
        ref={statisticsCardsRef}
        branchId={scope.activeBranchId}
        onFocusSale={(saleId) => salesTableRef.current?.focusSale(saleId)}
        onBranchScopeChange={handleBranchScopeChange}
      />
      <Filters onFilterChange={handleFilterChange} />
      <SalesTable
        ref={salesTableRef}
        filters={filters}
        onSaleChanged={handleSaleChanged}
        canCreate={canCreate}
        onSaleCreated={handleSaleCreated}
        branchId={scope.activeBranchId}
        onBranchScopeChange={handleBranchScopeChange}
      />
    </div>
  );
}


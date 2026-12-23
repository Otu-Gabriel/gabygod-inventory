"use client";

import { useMemo } from "react";
import { CustomerStatisticsCards } from "./CustomerStatisticsCards";
import { CustomersTable } from "./CustomersTable";
import { useBranchScope } from "@/hooks/useBranchScope";
import type { BranchScope } from "@/lib/branch-scope";

export function CustomersPageClient({
  branchScope,
  initialActiveBranchId = "",
}: {
  branchScope?: BranchScope;
  initialActiveBranchId?: string;
}) {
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

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
          Customers
        </h1>
        <p className="text-muted-foreground">
          Manage your customers and view their purchase history
        </p>
      </div>
      {scope.branchScope.mode === "all" ? (
        <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
          <strong className="font-medium text-foreground">Consolidated view</strong>
          {" — "}
          Sales totals and KPIs include all branches.
        </p>
      ) : null}
      <CustomerStatisticsCards branchId={scope.activeBranchId} />
      <CustomersTable branchId={scope.activeBranchId} />
    </div>
  );
}
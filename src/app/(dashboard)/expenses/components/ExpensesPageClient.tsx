"use client";

import { useMemo, useRef } from "react";
import {
  dashboardPageSpacingClass,
  dashboardPageSubtitleClass,
  dashboardPageTitleClass,
} from "@/lib/dashboard-card";
import {
  ExpenseStatisticsCards,
  type ExpenseStatisticsCardsRef,
} from "./ExpenseStatisticsCards";
import { ExpensesTable } from "./ExpensesTable";
import { useBranchScope } from "@/hooks/useBranchScope";
import type { BranchScope } from "@/lib/branch-scope";

export function ExpensesPageClient({
  branchScope,
  initialActiveBranchId = "",
}: {
  branchScope?: BranchScope;
  initialActiveBranchId?: string;
}) {
  const statsRef = useRef<ExpenseStatisticsCardsRef>(null);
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
    <div className={dashboardPageSpacingClass}>
      <div>
        <h1 className={dashboardPageTitleClass}>Expenses</h1>
        <p className={dashboardPageSubtitleClass}>
          Record operating costs. They reduce net profit and do not change
          product cost or cash received.
        </p>
      </div>
      {scope.branchScope.mode === "all" ? (
        <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
          <strong className="font-medium text-foreground">Consolidated view</strong>
          {" — "}
          Expense totals include all branches.
        </p>
      ) : null}
      <ExpenseStatisticsCards
        ref={statsRef}
        branchId={scope.activeBranchId}
      />
      <ExpensesTable
        branchId={scope.activeBranchId}
        onChanged={() => statsRef.current?.refresh()}
      />
    </div>
  );
}
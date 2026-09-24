"use client";

import { useRef } from "react";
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
import type { ExpenseRecord } from "./ExpenseFormDialog";

export function ExpensesPageClient({
  initialData,
}: {
  initialData?: {
    expenses: ExpenseRecord[];
    pagination?: {
      total?: number;
      totalPages?: number;
    };
  } | null;
}) {
  const statsRef = useRef<ExpenseStatisticsCardsRef>(null);

  return (
    <div className={dashboardPageSpacingClass}>
      <div>
        <h1 className={dashboardPageTitleClass}>Expenses</h1>
        <p className={dashboardPageSubtitleClass}>
          Record operating costs. They reduce net profit and do not change
          product cost or cash in drawer.
        </p>
      </div>
      <ExpenseStatisticsCards ref={statsRef} />
      <ExpensesTable
        initialData={initialData}
        onChanged={() => statsRef.current?.refresh()}
      />
    </div>
  );
}

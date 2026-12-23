"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBranchScope } from "@/hooks/useBranchScope";
import { appendActiveBranchId } from "@/lib/branch-fetch-params";
import { useActiveBranchChangedRefetch } from "@/hooks/useActiveBranchChangedRefetch";
import type { BranchScope } from "@/lib/branch-scope";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListOrdered, AlertTriangle, Banknote } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";
import { formatSaleNumberShort } from "@/lib/sale-number";
import { DataTableSkeleton } from "@/components/ui/table-skeletons";
import {
  dashboardSectionCardClass,
  dashboardSectionCardHeaderClass,
  dashboardSectionCardTitleClass,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import {
  TablePaginationBar,
  DEFAULT_TABLE_PAGE_SIZE,
} from "@/components/dashboard/TablePaginationBar";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { formatExpenseCategoryLabel } from "@/lib/expenses";
import { formatPaymentMethodLabel } from "@/lib/sale-payments";

const NARROW_MAX = "(max-width: 767px)";

/** On a phone, wait until the card is near the viewport before fetching. */
function useFetchWhenNear(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!active) return;
    const media = window.matchMedia(NARROW_MAX);
    if (!media.matches) {
      setReady(true);
      return;
    }

    const node = ref.current;
    if (!node) return;

    let settled = false;
    const enable = () => {
      if (settled) return;
      settled = true;
      setReady(true);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) enable();
      },
      { rootMargin: "240px 0px" }
    );
    observer.observe(node);

    const onMedia = () => {
      if (!media.matches) enable();
    };
    media.addEventListener("change", onMedia);

    return () => {
      observer.disconnect();
      media.removeEventListener("change", onMedia);
    };
  }, [active]);

  return { ref, ready: active && ready };
}

const TX_COLUMN_LABELS = ["Sale", "Customer", "Time", "Amount"];
const STOCK_COLUMN_LABELS = ["Product", "SKU", "Stock", "Min"];
const EXPENSE_COLUMN_LABELS = ["Category", "Paid with", "Time", "Amount"];

interface TxRow {
  id: string;
  saleNumber: string;
  customerName: string;
  totalAmount: number;
  saleDate: string;
}

interface StockRow {
  id: string;
  name: string;
  sku: string;
  stock: number;
  minStock: number;
  category: string;
}

interface ExpenseRow {
  id: string;
  category: string;
  amount: number;
  paymentMethod: string | null;
  createdAt: string;
}

export function DashboardPaginatedTables({
  branchScope,
  initialActiveBranchId = "",
}: {
  branchScope?: BranchScope;
  initialActiveBranchId?: string;
} = {}) {
  const formatCurrency = useCurrency();
  const { data: session } = useSession();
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
  const branchId = scope.activeBranchId;
  const canSeeExpenses = Boolean(
    session?.user?.permissions &&
      hasPermission(session.user.permissions, Permission.VIEW_EXPENSES)
  );
  const lowStockPanel = useFetchWhenNear(true);
  const expensePanel = useFetchWhenNear(canSeeExpenses);

  const [txPage, setTxPage] = useState(1);
  const [txPageSize, setTxPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [txTotalPages, setTxTotalPages] = useState(1);
  const [txLoading, setTxLoading] = useState(true);
  const [txRows, setTxRows] = useState<TxRow[]>([]);
  const [txTotal, setTxTotal] = useState(0);

  const [stockPage, setStockPage] = useState(1);
  const [stockPageSize, setStockPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [stockTotalPages, setStockTotalPages] = useState(1);
  const [stockLoading, setStockLoading] = useState(true);
  const [stockRows, setStockRows] = useState<StockRow[]>([]);
  const [stockTotal, setStockTotal] = useState(0);

  const [expPage, setExpPage] = useState(1);
  const [expPageSize, setExpPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [expTotalPages, setExpTotalPages] = useState(1);
  const [expLoading, setExpLoading] = useState(true);
  const [expRows, setExpRows] = useState<ExpenseRow[]>([]);
  const [expTotal, setExpTotal] = useState(0);

  const fetchTransactions = useCallback(async (options?: { useCookieOnly?: boolean }) => {
    if (!branchId) return;
    setTxLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(txPage),
        limit: String(txPageSize),
      });
      appendActiveBranchId(params, branchId, options);
      const res = await fetch(
        `/api/dashboard/today-transactions?${params.toString()}`,
      );
      if (!res.ok) return;
      const data = await res.json();
      setTxRows(data.transactions || []);
      setTxTotalPages(data.pagination?.totalPages || 1);
      setTxTotal(data.pagination?.total || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setTxLoading(false);
    }
  }, [txPage, txPageSize, branchId]);

  const fetchLowStock = useCallback(async (options?: { useCookieOnly?: boolean }) => {
    if (!branchId) return;
    setStockLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(stockPage),
        limit: String(stockPageSize),
      });
      appendActiveBranchId(params, branchId, options);
      const res = await fetch(`/api/dashboard/low-stock?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      setStockRows(data.products || []);
      setStockTotalPages(data.pagination?.totalPages || 1);
      setStockTotal(data.pagination?.total || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setStockLoading(false);
    }
  }, [stockPage, stockPageSize, branchId]);

  const fetchExpenses = useCallback(async (options?: { useCookieOnly?: boolean }) => {
    if (!canSeeExpenses || !branchId) {
      setExpLoading(false);
      return;
    }
    setExpLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(expPage),
        limit: String(expPageSize),
      });
      appendActiveBranchId(params, branchId, options);
      const res = await fetch(
        `/api/dashboard/today-expenses?${params.toString()}`,
      );
      if (!res.ok) return;
      const data = await res.json();
      setExpRows(data.expenses || []);
      setExpTotalPages(data.pagination?.totalPages || 1);
      setExpTotal(data.pagination?.total || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setExpLoading(false);
    }
  }, [canSeeExpenses, expPage, expPageSize, branchId]);

  useEffect(() => {
    void fetchTransactions();
  }, [fetchTransactions]);

  useEffect(() => {
    if (!lowStockPanel.ready) return;
    void fetchLowStock();
  }, [lowStockPanel.ready, fetchLowStock]);

  useEffect(() => {
    if (!expensePanel.ready) return;
    void fetchExpenses();
  }, [expensePanel.ready, fetchExpenses]);

  const refetchAll = useCallback(
    (options: { useCookieOnly: true }) => {
      void fetchTransactions(options);
      if (lowStockPanel.ready) void fetchLowStock(options);
      if (expensePanel.ready) void fetchExpenses(options);
    },
    [
      fetchTransactions,
      fetchLowStock,
      fetchExpenses,
      lowStockPanel.ready,
      expensePanel.ready,
    ]
  );

  useActiveBranchChangedRefetch(refetchAll);

  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-1 gap-2.5",
        canSeeExpenses ? "md:grid-cols-2 lg:grid-cols-3" : "md:grid-cols-2"
      )}
    >
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardSectionCardHeaderClass}>
          <CardTitle className={dashboardSectionCardTitleClass}>
            Today&apos;s transactions
          </CardTitle>
          <div
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
              "bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary",
            )}
          >
            <ListOrdered className="h-3.5 w-3.5" aria-hidden />
          </div>
        </CardHeader>
        <CardContent className={dashboardSectionTableContentClass}>
          {txLoading ? (
            <div className="min-w-0 px-3 sm:px-0">
              <DataTableSkeleton
                columnCount={4}
                rowCount={txPageSize}
                size="compact"
                columnLabels={TX_COLUMN_LABELS}
              />
            </div>
          ) : txRows.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-muted-foreground sm:px-0">
              No transactions today
            </div>
          ) : (
            <div className="min-w-0 overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
              <Table className="w-full min-w-[17.5rem]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="h-8 px-2 py-2 text-left text-xs sm:px-3">
                      Sale
                    </TableHead>
                    <TableHead className="h-8 px-2 py-2 text-left text-xs sm:px-3">
                      Customer
                    </TableHead>
                    <TableHead className="h-8 px-2 py-2 text-left text-xs sm:px-3">
                      Time
                    </TableHead>
                    <TableHead className="h-8 px-2 py-2 text-right text-xs sm:px-3">
                      Amount
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {txRows.map((transaction) => (
                    <TableRow key={transaction.id}>
                      <TableCell
                        className="px-2 py-1.5 text-xs font-medium tabular-nums sm:px-3"
                        title={transaction.saleNumber}
                      >
                        {formatSaleNumberShort(transaction.saleNumber)}
                      </TableCell>
                      <TableCell className="max-w-[120px] px-2 py-1.5 text-xs sm:max-w-none sm:px-3">
                        <span className="line-clamp-2 break-words sm:line-clamp-none">
                          {transaction.customerName}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-2 py-1.5 text-xs tabular-nums sm:px-3">
                        {new Date(transaction.saleDate).toLocaleTimeString(
                          "en-US",
                          {
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-2 py-1.5 text-right text-xs tabular-nums sm:px-3">
                        {formatCurrency(transaction.totalAmount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <div className="px-3 sm:px-0">
            <TablePaginationBar
              page={txPage}
              totalPages={txTotalPages}
              pageSize={txPageSize}
              totalCount={txTotal}
              disabled={txLoading}
              onPageChange={setTxPage}
              onPageSizeChange={(size) => {
                setTxPageSize(size);
                setTxPage(1);
              }}
            />
          </div>
        </CardContent>
      </Card>

      <div ref={lowStockPanel.ref} className="min-w-0">
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardSectionCardHeaderClass}>
          <CardTitle className={dashboardSectionCardTitleClass}>
            Low stock alerts
          </CardTitle>
          <div
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
              "bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300",
            )}
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
          </div>
        </CardHeader>
        <CardContent className={dashboardSectionTableContentClass}>
          {stockLoading ? (
            <div className="min-w-0 px-3 sm:px-0">
              <DataTableSkeleton
                columnCount={4}
                rowCount={stockPageSize}
                size="compact"
                columnLabels={STOCK_COLUMN_LABELS}
              />
            </div>
          ) : stockRows.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-muted-foreground sm:px-0">
              No products at or below minimum stock
            </div>
          ) : (
            <div className="min-w-0 overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
              <Table className="w-full min-w-[17.5rem]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="h-8 px-2 py-2 text-left text-xs sm:px-3">
                      Product
                    </TableHead>
                    <TableHead className="h-8 px-2 py-2 text-left text-xs sm:px-3">
                      SKU
                    </TableHead>
                    <TableHead className="h-8 px-2 py-2 text-right text-xs sm:px-3">
                      Stock
                    </TableHead>
                    <TableHead className="h-8 px-2 py-2 text-right text-xs sm:px-3">
                      Min
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stockRows.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="max-w-[7rem] px-2 py-1.5 text-xs font-medium sm:max-w-none sm:px-3">
                        <span className="line-clamp-2 break-words sm:line-clamp-none">
                          {p.name}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-2 py-1.5 text-xs text-muted-foreground sm:px-3">
                        {p.sku}
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-2 py-1.5 text-right text-xs tabular-nums text-amber-700 dark:text-amber-400 sm:px-3">
                        {p.stock}
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-2 py-1.5 text-right text-xs tabular-nums text-muted-foreground sm:px-3">
                        {p.minStock}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <div className="px-3 sm:px-0">
            <TablePaginationBar
              page={stockPage}
              totalPages={stockTotalPages}
              pageSize={stockPageSize}
              totalCount={stockTotal}
              disabled={stockLoading}
              onPageChange={setStockPage}
              onPageSizeChange={(size) => {
                setStockPageSize(size);
                setStockPage(1);
              }}
            />
          </div>
        </CardContent>
      </Card>
      </div>

      {canSeeExpenses ? (
        <div ref={expensePanel.ref} className="min-w-0">
        <Card className={dashboardSectionCardClass}>
          <CardHeader className={dashboardSectionCardHeaderClass}>
            <CardTitle className={dashboardSectionCardTitleClass}>
              Today&apos;s expenses
            </CardTitle>
            <div
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
                "bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300",
              )}
            >
              <Banknote className="h-3.5 w-3.5" aria-hidden />
            </div>
          </CardHeader>
          <CardContent className={dashboardSectionTableContentClass}>
            {expLoading ? (
              <div className="min-w-0 px-3 sm:px-0">
                <DataTableSkeleton
                  columnCount={4}
                  rowCount={expPageSize}
                  size="compact"
                  columnLabels={EXPENSE_COLUMN_LABELS}
                />
              </div>
            ) : expRows.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-muted-foreground sm:px-0">
                No expenses today
              </div>
            ) : (
              <div className="min-w-0 overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
                <Table className="w-full min-w-[17.5rem]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="h-8 px-2 py-2 text-left text-xs sm:px-3">
                        Category
                      </TableHead>
                      <TableHead className="h-8 px-2 py-2 text-left text-xs sm:px-3">
                        Paid with
                      </TableHead>
                      <TableHead className="h-8 px-2 py-2 text-left text-xs sm:px-3">
                        Time
                      </TableHead>
                      <TableHead className="h-8 px-2 py-2 text-right text-xs sm:px-3">
                        Amount
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {expRows.map((expense) => (
                      <TableRow key={expense.id}>
                        <TableCell className="max-w-[7rem] px-2 py-1.5 text-xs font-medium sm:max-w-none sm:px-3">
                          <span className="line-clamp-2 break-words sm:line-clamp-none">
                            {formatExpenseCategoryLabel(expense.category)}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-2 py-1.5 text-xs text-muted-foreground sm:px-3">
                          {expense.paymentMethod
                            ? formatPaymentMethodLabel(expense.paymentMethod)
                            : "Unspecified"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-2 py-1.5 text-xs tabular-nums sm:px-3">
                          {new Date(expense.createdAt).toLocaleTimeString(
                            "en-US",
                            {
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-2 py-1.5 text-right text-xs tabular-nums sm:px-3">
                          {formatCurrency(expense.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            <div className="px-3 sm:px-0">
              <TablePaginationBar
                page={expPage}
                totalPages={expTotalPages}
                pageSize={expPageSize}
                totalCount={expTotal}
                disabled={expLoading}
                onPageChange={setExpPage}
                onPageSizeChange={(size) => {
                  setExpPageSize(size);
                  setExpPage(1);
                }}
              />
            </div>
          </CardContent>
        </Card>
        </div>
      ) : null}
    </div>
  );
}

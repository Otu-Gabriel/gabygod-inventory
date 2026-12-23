"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { appendActiveBranchId } from "@/lib/branch-fetch-params";
import { useActiveBranchChangedRefetch } from "@/hooks/useActiveBranchChangedRefetch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Edit, Eye, Plus, Search, Trash2 } from "lucide-react";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { TablePageSkeleton } from "@/components/ui/table-skeletons";
import {
  dashboardFilteredTableContentClass,
  dashboardSectionCardClass,
  dashboardSectionCardTitleClass,
  dashboardTableCardHeaderClass,
  dashboardTableFilterSearchClass,
  dashboardTableFilterSelectsClass,
  dashboardTableFiltersClass,
  dashboardToolbarActionsClass,
} from "@/lib/dashboard-card";
import { CollapsibleFilterPanel } from "@/components/dashboard/CollapsibleFilterPanel";
import {
  DEFAULT_TABLE_PAGE_SIZE,
  TablePaginationBar,
} from "@/components/dashboard/TablePaginationBar";
import { useConfirm } from "@/components/confirm/ConfirmProvider";
import { toast } from "sonner";
import { readApiError } from "@/lib/api-errors";
import { useCurrency } from "@/hooks/useCurrency";
import { cn, formatDate } from "@/lib/utils";
import {
  EXPENSE_CATEGORIES,
  formatExpenseCategoryLabel,
} from "@/lib/expenses";
import { formatPaymentMethodLabel } from "@/lib/sale-payments";
import {
  ExpenseFormDialog,
  type ExpenseRecord,
} from "./ExpenseFormDialog";
import { ExpenseDetailsModal } from "./ExpenseDetailsModal";

const SEARCH_DEBOUNCE_MS = 400;

const EXPENSE_TABLE_COLUMN_LABELS = [
  "Date",
  "Category",
  "Amount",
  "Paid with",
  "Notes",
  "Branch",
  "Recorded by",
  "Actions",
];

export function ExpensesTable({
  branchId = "",
  onChanged,
}: {
  branchId?: string;
  onChanged?: () => void;
} = {}) {
  const formatCurrency = useCurrency();
  const { data: session } = useSession();
  const confirm = useConfirm();
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const isFirstFetch = useRef(true);
  const seededBranchRef = useRef(branchId);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(
    null
  );
  const [editOpen, setEditOpen] = useState(false);
  const [viewingExpense, setViewingExpense] = useState<ExpenseRecord | null>(
    null
  );
  const [detailsOpen, setDetailsOpen] = useState(false);

  const canCreate = hasPermission(
    session?.user?.permissions ?? [],
    Permission.CREATE_EXPENSES
  );
  const canEdit = hasPermission(
    session?.user?.permissions ?? [],
    Permission.EDIT_EXPENSES
  );
  const canDelete = hasPermission(
    session?.user?.permissions ?? [],
    Permission.DELETE_EXPENSES
  );
  const columnLabels = EXPENSE_TABLE_COLUMN_LABELS;

  const openDetails = (expense: ExpenseRecord) => {
    setViewingExpense(expense);
    setDetailsOpen(true);
  };

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch((prev) => {
        if (prev !== searchInput) {
          setPage(1);
        }
        return searchInput;
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [searchInput]);

  useEffect(() => {
    if (!branchId || branchId === seededBranchRef.current) return;
    seededBranchRef.current = branchId;
    setPage(1);
  }, [branchId]);

  const fetchExpenses = useCallback(
    async (options?: { useCookieOnly?: boolean }) => {
    if (!branchId) return;
    try {
      if (isFirstFetch.current) {
        setInitialLoading(true);
      } else {
        setIsRefreshing(true);
      }
      const params = new URLSearchParams({
        page: page.toString(),
        limit: String(pageSize),
      });
      if (search) params.append("search", search);
      if (category && category !== "all") params.append("category", category);
      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);
      appendActiveBranchId(params, branchId, options);

      const response = await fetch(`/api/expenses?${params}`);
      const data = await response.json();
      setExpenses(data.expenses || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotalCount(data.pagination?.total || 0);
    } catch (error) {
      console.error("Error fetching expenses:", error);
    } finally {
      setInitialLoading(false);
      setIsRefreshing(false);
      isFirstFetch.current = false;
    }
  },
  [page, pageSize, search, category, startDate, endDate, branchId]);

  useEffect(() => {
    if (!branchId) return;
    void fetchExpenses();
  }, [branchId, page, pageSize, search, category, startDate, endDate, fetchExpenses]);

  useActiveBranchChangedRefetch(fetchExpenses);

  const handleChanged = () => {
    fetchExpenses();
    onChanged?.();
  };

  const handleDelete = async (expense: ExpenseRecord) => {
    const ok = await confirm({
      title: "Delete expense?",
      description: `${formatExpenseCategoryLabel(expense.category)} for ${formatCurrency(expense.amount)} will be permanently removed.`,
      confirmLabel: "Delete",
      variant: "destructive",
    });
    if (!ok) return;

    try {
      const response = await fetch(`/api/expenses/${expense.id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        toast.success("Expense deleted");
        handleChanged();
      } else {
        toast.error(await readApiError(response, "Failed to delete expense"));
      }
    } catch {
      toast.error("Failed to delete expense. Check your connection and try again.");
    }
  };

  const activeFilterCount =
    (search ? 1 : 0) +
    (category !== "all" ? 1 : 0) +
    (startDate ? 1 : 0) +
    (endDate ? 1 : 0);

  if (initialLoading) {
    return (
      <TablePageSkeleton
        columnCount={columnLabels.length}
        rowCount={10}
        toolbar="filters"
        columnLabels={columnLabels}
      />
    );
  }

  return (
    <>
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardTableCardHeaderClass}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-1">
              <CardTitle className={dashboardSectionCardTitleClass}>
                Expenses
              </CardTitle>
              <p className="text-[0.65rem] text-muted-foreground sm:text-xs">
                Filter by date or category. Amounts are operating costs, not
                product cost.
              </p>
            </div>
            {canCreate ? (
              <div className={dashboardToolbarActionsClass}>
                <ExpenseFormDialog onSuccess={handleChanged}>
                  <Button className="w-full sm:w-auto">
                    <Plus className="mr-2 h-4 w-4" />
                    Add expense
                  </Button>
                </ExpenseFormDialog>
              </div>
            ) : null}
          </div>
          <CollapsibleFilterPanel
            embedded
            activeCount={activeFilterCount}
          >
            <div className={dashboardTableFiltersClass}>
              <div className={dashboardTableFilterSearchClass}>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-10 pl-9"
                  type="search"
                  placeholder="Search notes or category..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>
              <div className={dashboardTableFilterSelectsClass}>
                <Select
                  value={category}
                  onValueChange={(value) => {
                    setCategory(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[160px]">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All categories</SelectItem>
                    {EXPENSE_CATEGORIES.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-[150px]"
                  aria-label="Start date"
                />
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-[150px]"
                  aria-label="End date"
                />
              </div>
            </div>
          </CollapsibleFilterPanel>
        </CardHeader>
        <CardContent
          className={dashboardFilteredTableContentClass}
          aria-busy={isRefreshing}
        >
          <Table>
            <TableHeader>
              <TableRow>
                {columnLabels.map((label) => (
                  <TableHead key={label}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columnLabels.length}
                    className="py-8 text-center text-muted-foreground"
                  >
                    No expenses found
                  </TableCell>
                </TableRow>
              ) : (
                expenses.map((expense) => (
                  <TableRow
                    key={expense.id}
                    className={cn(
                      "cursor-pointer hover:bg-muted/50",
                      detailsOpen &&
                        viewingExpense?.id === expense.id &&
                        "bg-muted/40"
                    )}
                    onClick={() => openDetails(expense)}
                  >
                    <TableCell className="whitespace-nowrap">
                      {formatDate(expense.date)}
                    </TableCell>
                    <TableCell>
                      {formatExpenseCategoryLabel(expense.category)}
                    </TableCell>
                    <TableCell className="font-medium tabular-nums">
                      {formatCurrency(expense.amount)}
                    </TableCell>
                    <TableCell>
                      {expense.paymentMethod
                        ? formatPaymentMethodLabel(expense.paymentMethod)
                        : "—"}
                    </TableCell>
                    <TableCell className="max-w-[16rem] truncate text-muted-foreground">
                      {expense.notes || "—"}
                    </TableCell>
                    <TableCell>{expense.branch?.name ?? "—"}</TableCell>
                    <TableCell>{expense.user?.name ?? "—"}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openDetails(expense)}
                          aria-label="View expense"
                          title="View"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {canEdit ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditingExpense(expense);
                              setEditOpen(true);
                            }}
                            aria-label="Edit expense"
                            title="Edit"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                        ) : null}
                        {canDelete ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(expense)}
                            aria-label="Delete expense"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <TablePaginationBar
            page={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </CardContent>
      </Card>
      <ExpenseDetailsModal
        expense={viewingExpense}
        open={detailsOpen}
        onOpenChange={(open) => {
          setDetailsOpen(open);
          if (!open) setViewingExpense(null);
        }}
        canEdit={canEdit}
        onEdit={(expense) => {
          setEditingExpense(expense);
          setEditOpen(true);
        }}
      />
      <ExpenseFormDialog
        expense={editingExpense}
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setEditingExpense(null);
        }}
        onSuccess={handleChanged}
      />
    </>
  );
}

"use client";

import {
  useState,
  useEffect,
  useImperativeHandle,
  forwardRef,
  useRef,
  useCallback,
} from "react";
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
import { formatDate, cn } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";
import { Edit, Trash2, Eye, Plus } from "lucide-react";
import { AddSaleModal } from "./AddSaleModal";
import { useSession } from "next-auth/react";
import { Permission, Role, type InstallmentPricingAdjustment } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { SaleDetailsModal } from "./SaleDetailsModal";
import { EditSaleModal } from "./EditSaleModal";
import { saleItemLineCogs } from "@/lib/product-variations";
import { formatSaleNumberShort } from "@/lib/sale-number";
import { DataTableSkeleton } from "@/components/ui/table-skeletons";
import { useConfirm } from "@/components/confirm/ConfirmProvider";
import { toast } from "sonner";
import { readApiError } from "@/lib/api-errors";
import { ProductDetailsModal } from "@/components/inventory/ProductDetailsModal";
import { useProductDetailsViewer } from "@/hooks/useProductDetailsViewer";
import {
  dashboardSectionCardClass,
  dashboardSectionCardHeaderClass,
  dashboardSectionCardTitleClass,
  dashboardSectionTableContentClass,
  dashboardFilteredTableContentClass,
} from "@/lib/dashboard-card";
import {
  TablePaginationBar,
  DEFAULT_TABLE_PAGE_SIZE,
} from "@/components/dashboard/TablePaginationBar";

const SALES_TABLE_COLUMN_LABELS = [
  "Sale",
  "Customer",
  "Products",
  "Date",
  "Amount",
  "Status",
  "Actions",
] as const;

interface Sale {
  id: string;
  saleNumber: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  totalAmount: number;
  saleDate: string;
  status: string;
  paymentMethod?: string;
  notes?: string;
  payments?: Array<{ method: string; amount: number }>;
  items: Array<{
    productId?: string;
    product: {
      id?: string;
      name: string;
      sku: string;
      cost?: number | null;
    };
    quantity: number;
    price: number;
    discount: number;
    subtotal: number;
    lineCOGS?: number | null;
  }>;
  user?: {
    name: string;
    email: string;
  };
  installmentPlan?: {
    catalogTotal: number;
    pricingAdjustment: InstallmentPricingAdjustment;
    adjustmentValue: number | null;
    adjustmentAmount: number;
    totalAmount: number;
    collected?: number;
    remaining?: number;
  } | null;
}

export interface SalesTableRef {
  refresh: () => void;
  focusSale: (saleId: string) => void;
}

interface SalesTableProps {
  filters?: {
    search: string;
    status: string;
    productId: string;
  };
  onSaleChanged?: () => void; // Callback when sale is created, updated, or deleted
  /** Show “Add Sale” next to the table title (refreshes list + stats via onSaleCreated). */
  canCreate?: boolean;
  onSaleCreated?: () => void;
  initialData?: {
    sales: Sale[];
    pagination?: {
      page?: number;
      total?: number;
      totalPages?: number;
    };
  } | null;
  onBranchScopeChange?: (
    scope: { mode: "all" } | { mode: "branch"; branchId: string }
  ) => void;
  branchId?: string;
}

export const SalesTable = forwardRef<SalesTableRef, SalesTableProps>(
  (
    {
      filters = { search: "", status: "", productId: "" },
      onSaleChanged,
      canCreate = false,
      onSaleCreated,
      initialData: _initialData,
      onBranchScopeChange,
      branchId = "",
    },
    ref
  ) => {
    const formatCurrency = useCurrency();
    const { data: session } = useSession();
    const confirm = useConfirm();
    const productViewer = useProductDetailsViewer();
    const [sales, setSales] = useState<Sale[]>([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
    const [totalPages, setTotalPages] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [editOpen, setEditOpen] = useState(false);
    const [highlightedSaleId, setHighlightedSaleId] = useState<string | null>(
      null
    );

    const canEdit =
      session?.user?.permissions &&
      hasPermission(session.user.permissions, Permission.EDIT_SALES);
    const canDelete =
      session?.user?.permissions &&
      hasPermission(session.user.permissions, Permission.DELETE_SALES);
    const canViewInstallments = hasPermission(
      session?.user?.permissions ?? [],
      Permission.VIEW_INSTALLMENTS
    );
    const isAdmin =
      session?.user?.role === Role.ADMIN ||
      (session?.user?.permissions &&
        hasPermission(session.user.permissions, Permission.FULL_ACCESS));

    const highlightClearTimer = useRef<number | null>(null);
    const seededBranchRef = useRef(branchId);

    useEffect(() => {
      if (!branchId || branchId === seededBranchRef.current) return;
      seededBranchRef.current = branchId;
      setPage(1);
    }, [branchId]);

    const fetchSales = useCallback(
      async (options?: { useCookieOnly?: boolean }) => {
      if (!branchId) return;
      try {
        setLoading(true);
        const params = new URLSearchParams();
        params.append("page", page.toString());
        params.append("limit", String(pageSize));
        if (filters.search) params.append("search", filters.search);
        if (filters.status) params.append("status", filters.status);
        if (filters.productId) params.append("productId", filters.productId);
        appendActiveBranchId(params, branchId, options);

        const response = await fetch(`/api/sales?${params.toString()}`);
        const data = await response.json();
        if (!response.ok) {
          toast.error(
            typeof data?.error === "string" && data.error.trim()
              ? data.error
              : "Failed to load sales"
          );
          return;
        }
        setSales(data.sales || []);
        setTotalPages(data.pagination?.totalPages || 1);
        setTotalCount(data.pagination?.total || 0);
        if (data.branchScope) {
          onBranchScopeChange?.(data.branchScope);
        }
      } catch (error) {
        console.error("Error fetching sales:", error);
      } finally {
        setLoading(false);
      }
    },
    [page, pageSize, filters, branchId, onBranchScopeChange]);

    useEffect(() => {
      if (!branchId) return;
      void fetchSales();
    }, [branchId, page, pageSize, filters, fetchSales]);

    useActiveBranchChangedRefetch(fetchSales);

    const handleDelete = async (id: string, saleNumber?: string) => {
      const ok = await confirm({
        title: "Delete sale?",
        description: saleNumber
          ? `Sale ${saleNumber} will be permanently removed. Stock and related records may be affected.`
          : "This sale will be permanently removed. Stock and related records may be affected.",
        confirmLabel: "Delete",
        variant: "destructive",
      });
      if (!ok) return;

      try {
        const response = await fetch(`/api/sales/${id}`, {
          method: "DELETE",
        });

        if (response.ok) {
          const data = (await response.json().catch(() => null)) as {
            stockRestored?: boolean;
            message?: string;
          } | null;
          toast.success(
            data?.stockRestored
              ? "Sale deleted. Stock returned to inventory."
              : data?.message || "Sale deleted"
          );
          fetchSales();
          onSaleChanged?.();
        } else {
          toast.error(await readApiError(response, "Failed to delete sale"));
        }
      } catch {
        toast.error("Failed to delete sale. Check your connection and try again.");
      }
    };

    const handleViewDetails = async (saleId: string) => {
      try {
        const response = await fetch(`/api/sales/${saleId}`);
        if (response.ok) {
          const sale = await response.json();
          setSelectedSale(sale);
          setDetailsOpen(true);
        }
      } catch (error) {
        console.error("Error fetching sale details:", error);
      }
    };

    const focusSale = async (saleId: string) => {
      if (highlightClearTimer.current) {
        window.clearTimeout(highlightClearTimer.current);
      }

      setHighlightedSaleId(saleId);

      try {
        const params = new URLSearchParams();
        params.append("locateId", saleId);
        params.append("limit", String(pageSize));
        if (filters.search) params.append("search", filters.search);
        if (filters.status) params.append("status", filters.status);
        if (filters.productId) params.append("productId", filters.productId);

        const response = await fetch(`/api/sales?${params.toString()}`);
        const data = await response.json();

        if (!response.ok || !data.found) {
          toast.error(
            "That sale isn’t on the current list. Clear filters to find it."
          );
          return;
        }

        setPage(data.page);
      } catch (error) {
        console.error("Error focusing sale:", error);
      }

      highlightClearTimer.current = window.setTimeout(() => {
        setHighlightedSaleId((current) =>
          current === saleId ? null : current
        );
      }, 8000);
    };

    useImperativeHandle(ref, () => ({
      refresh: fetchSales,
      focusSale: (saleId: string) => {
        void focusSale(saleId);
      },
    }));

    useEffect(() => {
      if (!highlightedSaleId || loading) return;
      document
        .querySelector(`[data-sale-id="${highlightedSaleId}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, [highlightedSaleId, sales, loading]);

    const handleEdit = async (saleId: string) => {
      try {
        const response = await fetch(`/api/sales/${saleId}`);
        if (response.ok) {
          const sale = await response.json();
          setSelectedSale(sale);
          setEditOpen(true);
        }
      } catch (error) {
        console.error("Error fetching sale for edit:", error);
      }
    };

    const calculateProfit = (sale: Sale): number => {
      const cost = sale.items.reduce(
        (total, item) => total + saleItemLineCogs(item),
        0
      );
      return sale.totalAmount - cost;
    };

    return (
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardSectionCardHeaderClass}>
          <CardTitle className={dashboardSectionCardTitleClass}>
            Sales Transactions
          </CardTitle>
          {canCreate && (
            <AddSaleModal
              onSaleCreated={() => {
                onSaleCreated?.();
              }}
            >
              <Button size="sm" className="shrink-0">
                <Plus className="mr-2 h-4 w-4" />
                Record Sale
              </Button>
            </AddSaleModal>
          )}
        </CardHeader>
        <CardContent className={dashboardFilteredTableContentClass}>
          {loading ? (
            <DataTableSkeleton
              columnCount={7}
              rowCount={8}
              columnLabels={[...SALES_TABLE_COLUMN_LABELS]}
            />
          ) : (
            <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sale</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Products</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sales.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    No sales found
                  </TableCell>
                </TableRow>
              ) : (
                sales.map((sale) => (
                  <TableRow
                    key={sale.id}
                    data-sale-id={sale.id}
                    className={cn(
                      "cursor-pointer hover:bg-muted/50",
                      highlightedSaleId === sale.id &&
                        "bg-primary/10 ring-2 ring-inset ring-primary"
                    )}
                    onClick={() => handleViewDetails(sale.id)}
                  >
                    <TableCell
                      className="font-medium tabular-nums"
                      title={sale.saleNumber}
                    >
                      {formatSaleNumberShort(sale.saleNumber)}
                    </TableCell>
                    <TableCell>{sale.customerName}</TableCell>
                    <TableCell
                      className="max-w-xs"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-wrap gap-x-1 gap-y-0.5">
                        {sale.items.map((item, index) => {
                          const productId =
                            item.productId || item.product.id || null;
                          const clickable =
                            productViewer.canViewInventory && Boolean(productId);
                          return (
                            <span key={`${sale.id}-${productId ?? index}`}>
                              {clickable ? (
                                <button
                                  type="button"
                                  className="text-left text-primary underline-offset-2 hover:underline"
                                  disabled={
                                    productViewer.loadingId === productId
                                  }
                                  onClick={() =>
                                    void productViewer.openProduct(productId)
                                  }
                                >
                                  {item.product.name}
                                </button>
                              ) : (
                                <span>{item.product.name}</span>
                              )}
                              {index < sale.items.length - 1 ? (
                                <span className="text-muted-foreground">,</span>
                              ) : null}
                            </span>
                          );
                        })}
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(sale.saleDate)}</TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span>{formatCurrency(sale.totalAmount)}</span>
                        {sale.status === "installment" &&
                        canViewInstallments &&
                        sale.installmentPlan &&
                        sale.installmentPlan.collected != null &&
                        sale.installmentPlan.remaining != null ? (
                          <span className="mt-1 text-[0.6rem] leading-snug text-muted-foreground sm:text-[0.65rem]">
                            Collected{" "}
                            {formatCurrency(sale.installmentPlan.collected)} ·
                            remaining{" "}
                            {formatCurrency(sale.installmentPlan.remaining)}
                          </span>
                        ) : null}
                        {isAdmin && (
                          <span className="text-xs text-primary font-medium mt-1">
                            Profit: {formatCurrency(calculateProfit(sale))}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${
                          sale.status === "completed"
                            ? "bg-green-500/20 text-green-500"
                            : "bg-yellow-500/20 text-yellow-500"
                        }`}
                      >
                        {sale.status}
                      </span>
                    </TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleViewDetails(sale.id)}
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEdit(sale.id)}
                            title="Edit Sale"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(sale.id, sale.saleNumber)}
                            title="Delete Sale"
                          >
                            <Trash2 className="h-4 w-4 text-primary" />
                          </Button>
                        )}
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
            pageSize={pageSize}
            totalCount={totalCount}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
            </>
          )}
        </CardContent>
        <SaleDetailsModal
          sale={selectedSale}
          open={detailsOpen}
          onOpenChange={setDetailsOpen}
          onProductClick={
            productViewer.canViewInventory
              ? (productId) => void productViewer.openProduct(productId)
              : undefined
          }
          productLoadingId={productViewer.loadingId}
        />
        <EditSaleModal
          sale={selectedSale}
          open={editOpen}
          onOpenChange={setEditOpen}
          onSaleUpdated={() => {
            fetchSales();
            onSaleChanged?.();
          }}
        />
        <ProductDetailsModal
          product={productViewer.product}
          open={productViewer.open}
          onOpenChange={productViewer.setOpen}
          canViewProductCost={productViewer.canViewProductCost}
        />
      </Card>
    );
  }
);

SalesTable.displayName = "SalesTable";

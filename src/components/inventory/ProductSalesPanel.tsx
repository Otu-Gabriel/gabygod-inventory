"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DataTableSkeleton } from "@/components/ui/table-skeletons";
import {
  TablePaginationBar,
  DEFAULT_TABLE_PAGE_SIZE,
} from "@/components/dashboard/TablePaginationBar";
import { useCurrency } from "@/hooks/useCurrency";
import { formatDate } from "@/lib/utils";
import { formatSaleNumberShort } from "@/lib/sale-number";
import { Eye, Loader2 } from "lucide-react";
import { SaleDetailsModal } from "@/app/(dashboard)/sales/components/SaleDetailsModal";
import type { InstallmentPricingAdjustment } from "@prisma/client";

interface ProductSaleRow {
  id: string;
  saleNumber: string;
  customerName: string;
  saleDate: string;
  status: string;
  totalAmount: number;
  items: Array<{
    productId?: string;
    quantity: number;
    subtotal: number;
    product: { id?: string; name: string; sku: string };
  }>;
  payments?: Array<{ method: string; amount: number }>;
  user?: { name: string; email?: string };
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

function productLineTotals(sale: ProductSaleRow, productId: string) {
  const lines = sale.items.filter(
    (item) => (item.productId || item.product.id) === productId
  );
  const quantity = lines.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const amount = lines.reduce((sum, item) => sum + (item.subtotal || 0), 0);
  return { quantity, amount };
}

function statusClass(status: string) {
  if (status === "completed") return "bg-green-500/20 text-green-600";
  if (status === "cancelled" || status === "returned") {
    return "bg-red-500/20 text-red-600";
  }
  return "bg-amber-500/20 text-amber-700";
}

interface ProductSalesPanelProps {
  productId: string;
  active: boolean;
}

export function ProductSalesPanel({ productId, active }: ProductSalesPanelProps) {
  const formatCurrency = useCurrency();
  const [sales, setSales] = useState<ProductSaleRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedSale, setSelectedSale] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);

  const fetchSales = useCallback(async () => {
    if (!active || !productId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
        productId,
      });
      const response = await fetch(`/api/sales?${params.toString()}`);
      const data = await response.json();
      if (!response.ok) {
        setSales([]);
        return;
      }
      setSales(data.sales ?? []);
      setTotalPages(data.pagination?.totalPages ?? 1);
      setTotalCount(data.pagination?.total ?? 0);
    } catch {
      setSales([]);
    } finally {
      setLoading(false);
    }
  }, [active, productId, page, pageSize]);

  useEffect(() => {
    void fetchSales();
  }, [fetchSales]);

  useEffect(() => {
    if (!active) {
      setPage(1);
      setSelectedSale(null);
      setDetailsOpen(false);
    }
  }, [active, productId]);

  const openSale = async (saleId: string) => {
    setOpeningId(saleId);
    try {
      const response = await fetch(`/api/sales/${saleId}`);
      const data = await response.json();
      if (!response.ok) return;
      setSelectedSale(data);
      setDetailsOpen(true);
    } finally {
      setOpeningId(null);
    }
  };

  if (loading && sales.length === 0) {
    return (
      <DataTableSkeleton
        columnCount={6}
        rowCount={6}
        columnLabels={["Sale", "Date", "Customer", "Qty", "Amount", "Status"]}
      />
    );
  }

  if (!loading && sales.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border px-4 py-12 text-center text-sm text-muted-foreground">
        No sales include this product yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground sm:text-sm">
        Sales that include this product. Tap a row to open the full sale.
      </p>

      {/* Mobile cards */}
      <div className="space-y-2 md:hidden">
        {sales.map((sale) => {
          const { quantity, amount } = productLineTotals(sale, productId);
          return (
            <button
              key={sale.id}
              type="button"
              className="w-full rounded-lg border border-border bg-card p-3 text-left shadow-sm transition hover:bg-muted/40"
              onClick={() => void openSale(sale.id)}
              disabled={openingId === sale.id}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p
                    className="truncate font-semibold tabular-nums"
                    title={sale.saleNumber}
                  >
                    {formatSaleNumberShort(sale.saleNumber)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatDate(sale.saleDate)}
                  </p>
                </div>
                <Badge className={statusClass(sale.status)}>{sale.status}</Badge>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div>
                  <p className="text-[0.65rem] text-muted-foreground">Customer</p>
                  <p className="truncate font-medium">{sale.customerName}</p>
                </div>
                <div className="text-right">
                  <p className="text-[0.65rem] text-muted-foreground">
                    This product
                  </p>
                  <p className="font-medium tabular-nums">
                    {quantity} · {formatCurrency(amount)}
                  </p>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>Sale total {formatCurrency(sale.totalAmount)}</span>
                {openingId === sale.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <span className="inline-flex items-center gap-1 text-primary">
                    <Eye className="h-3.5 w-3.5" />
                    View
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sale</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead className="text-right">Qty</TableHead>
              <TableHead className="text-right">Line amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sales.map((sale) => {
              const { quantity, amount } = productLineTotals(sale, productId);
              return (
                <TableRow
                  key={sale.id}
                  className="cursor-pointer hover:bg-muted/40"
                  onClick={() => void openSale(sale.id)}
                >
                  <TableCell
                    className="font-medium tabular-nums"
                    title={sale.saleNumber}
                  >
                    {formatSaleNumberShort(sale.saleNumber)}
                  </TableCell>
                  <TableCell>{formatDate(sale.saleDate)}</TableCell>
                  <TableCell className="max-w-[12rem] truncate">
                    {sale.customerName}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {quantity}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(amount)}
                  </TableCell>
                  <TableCell>
                    <Badge className={statusClass(sale.status)}>
                      {sale.status}
                    </Badge>
                  </TableCell>
                  <TableCell
                    className="text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={openingId === sale.id}
                      onClick={() => void openSale(sale.id)}
                      title="View sale"
                    >
                      {openingId === sale.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <TablePaginationBar
        page={page}
        totalPages={Math.max(1, totalPages)}
        pageSize={pageSize}
        totalCount={totalCount}
        disabled={loading}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />

      <SaleDetailsModal
        sale={selectedSale as never}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />
    </div>
  );
}

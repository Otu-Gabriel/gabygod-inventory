"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/utils";
import { CardTableSkeleton } from "@/components/ui/table-skeletons";
import {
  dashboardSectionCardClass,
  dashboardSectionCardTitleClass,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import {
  DEFAULT_TABLE_PAGE_SIZE,
  TablePaginationBar,
} from "@/components/dashboard/TablePaginationBar";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";

type TransferRow = {
  id: string;
  quantity: number;
  note: string | null;
  createdAt: string;
  fromBranch: { name: string };
  toBranch: { name: string };
  product: { name: string; sku: string };
  createdBy: { name: string };
};

export function StockTransfersHistory({
  refreshKey = 0,
}: {
  refreshKey?: number;
}) {
  const [rows, setRows] = useState<TransferRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
      });
      const res = await fetch(`/api/inventory/transfers?${params}`);
      const data = await res.json();
      if (!res.ok) {
        setRows([]);
        setTotalPages(1);
        setTotalCount(0);
        return;
      }
      setRows(data.transfers ?? []);
      setTotalPages(data.pagination?.totalPages ?? 1);
      setTotalCount(data.pagination?.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  return (
    <Card className={dashboardSectionCardClass}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className={dashboardSectionCardTitleClass}>
          Transfer history
        </CardTitle>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void load()}
          disabled={loading}
          aria-label="Refresh transfer history"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </Button>
      </CardHeader>
      <CardContent className={dashboardSectionTableContentClass}>
        {loading && rows.length === 0 ? (
          <CardTableSkeleton
            columnCount={7}
            rowCount={5}
            columnLabels={[
              "Date",
              "Product",
              "Qty",
              "From",
              "To",
              "By",
              "Note",
            ]}
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Qty</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead>By</TableHead>
                  <TableHead className="hidden md:table-cell">Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-8 text-center text-muted-foreground"
                    >
                      No transfers yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="whitespace-nowrap text-sm">
                        {formatDate(row.createdAt)}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{row.product.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.product.sku}
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {row.quantity}
                      </TableCell>
                      <TableCell>{row.fromBranch.name}</TableCell>
                      <TableCell>{row.toBranch.name}</TableCell>
                      <TableCell>{row.createdBy.name}</TableCell>
                      <TableCell className="hidden max-w-[12rem] truncate md:table-cell">
                        {row.note?.trim() || "—"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            <TablePaginationBar
              page={page}
              pageSize={pageSize}
              totalPages={totalPages}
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
    </Card>
  );
}
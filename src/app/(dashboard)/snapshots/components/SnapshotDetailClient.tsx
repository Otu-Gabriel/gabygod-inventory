"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDate } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ArrowLeft,
  Download,
  GitCompare,
  Loader2,
  Printer,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { SnapshotSummaryCards } from "./SnapshotSummaryCards";
import { CombinedSnapshotSummaryCards } from "./CombinedSnapshotSummaryCards";
import { SnapshotDetailSkeleton } from "@/components/ui/table-skeletons";
import {
  dashboardSectionCardClass,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import type {
  InventorySnapshotCategoryRow,
  InventorySnapshotLineData,
  InventorySnapshotSummary,
} from "@/lib/inventory-snapshot";
import type {
  FinancialSnapshotSummary,
  SalesSnapshotSummary,
} from "@/lib/report-snapshot";

interface SnapshotDetailClientProps {
  snapshotId: string;
}

interface SnapshotDetail {
  id: string;
  name: string;
  note: string | null;
  snapshotType: "INVENTORY" | "COMBINED";
  capturedAt: string;
  periodLabel: string | null;
  includeCost: boolean;
  summary: InventorySnapshotSummary;
  categoryBreakdown: InventorySnapshotCategoryRow[];
  salesSummary: SalesSnapshotSummary | null;
  financialSummary: FinancialSnapshotSummary | null;
  lines: InventorySnapshotLineData[];
  createdBy: { id: string; name: string; email: string };
}

function formatStatus(status: string) {
  return status
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function SnapshotDetailClient({ snapshotId }: SnapshotDetailClientProps) {
  const router = useRouter();
  const formatCurrency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [snapshot, setSnapshot] = useState<SnapshotDetail | null>(null);
  const [compareTargetId, setCompareTargetId] = useState<string | null>(null);
  const [canDelete, setCanDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const [detailRes, listRes] = await Promise.all([
        fetch(`/api/snapshots/${snapshotId}`),
        fetch("/api/snapshots"),
      ]);
      const data = await detailRes.json();
      const listData = await listRes.json();

      if (!detailRes.ok) throw new Error(data.error || "Failed to load snapshot");

      setSnapshot(data.snapshot);
      setCanDelete(Boolean(data.canDelete));

      const snapshots = listData.snapshots ?? [];
      const current = data.snapshot as SnapshotDetail;
      if (current.snapshotType === "COMBINED") {
        const other = snapshots.find(
          (item: { id: string; snapshotType: string }) =>
            item.snapshotType === "COMBINED" && item.id !== current.id
        );
        setCompareTargetId(other?.id ?? null);
      } else {
        setCompareTargetId("live");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to load snapshot"
      );
    } finally {
      setLoading(false);
    }
  }, [snapshotId]);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const compareHref = useMemo(() => {
    if (!compareTargetId) return `/snapshots/compare?from=${snapshotId}`;
    return `/snapshots/compare?from=${snapshotId}&to=${compareTargetId}`;
  }, [compareTargetId, snapshotId]);

  const handleDelete = async () => {
    if (!snapshot) return;
    if (!confirm(`Delete snapshot "${snapshot.name}"?`)) return;

    setDeleting(true);
    try {
      const response = await fetch(`/api/snapshots/${snapshotId}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to delete snapshot");
      toast.success("Snapshot deleted");
      router.push("/snapshots");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete snapshot"
      );
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <SnapshotDetailSkeleton />;
  }

  if (!snapshot) {
    return (
      <div className="py-16 text-center text-muted-foreground">
        Snapshot not found.
      </div>
    );
  }

  const isCombined = snapshot.snapshotType === "COMBINED";
  const metaLine = isCombined
    ? `${formatDate(snapshot.capturedAt)} · ${snapshot.createdBy.name}${
        snapshot.periodLabel ? ` · Period ${snapshot.periodLabel}` : ""
      }`
    : `${formatDate(snapshot.capturedAt)} · ${snapshot.createdBy.name}`;

  return (
    <div className="snapshot-print space-y-4">
      <div className="flex flex-col gap-3 print:hidden sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit">
            <Link href="/snapshots">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Link>
          </Button>
          <div>
            <h1 className="text-sm font-semibold tracking-tight sm:text-base">
              {snapshot.name}
            </h1>
            <p className="text-sm text-muted-foreground">{metaLine}</p>
            {snapshot.note ? (
              <p className="mt-1 text-sm text-muted-foreground">{snapshot.note}</p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" />
            Print
          </Button>
          <Button variant="outline" onClick={() => {
            window.location.href = `/api/snapshots/${snapshotId}/export`;
          }}>
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
          <Button variant="outline" asChild disabled={!compareTargetId && isCombined}>
            <Link href={compareHref}>
              <GitCompare className="mr-2 h-4 w-4" />
              Compare
            </Link>
          </Button>
          {canDelete && (
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              Delete
            </Button>
          )}
        </div>
      </div>

      <div className="hidden border-b border-border pb-4 print:block">
        <h1 className="text-xl font-bold tracking-tight">{snapshot.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{metaLine}</p>
        {snapshot.note ? (
          <p className="mt-1 text-sm text-muted-foreground">{snapshot.note}</p>
        ) : null}
      </div>

      {isCombined ? (
        <>
          {snapshot.salesSummary && snapshot.financialSummary ? (
            <CombinedSnapshotSummaryCards
              salesSummary={snapshot.salesSummary}
              financialSummary={snapshot.financialSummary}
              includeCost={snapshot.includeCost}
              formatCurrency={formatCurrency}
            />
          ) : null}

          <section>
            <h2 className="mb-2 text-sm font-semibold text-foreground">Inventory</h2>
            <SnapshotSummaryCards
              summary={snapshot.summary}
              includeCost={snapshot.includeCost}
              formatCurrency={formatCurrency}
            />
          </section>
        </>
      ) : (
        <>
          <SnapshotSummaryCards
            summary={snapshot.summary}
            includeCost={snapshot.includeCost}
            formatCurrency={formatCurrency}
          />

          <Card className={dashboardSectionCardClass}>
            <CardHeader>
              <CardTitle className="text-sm">By category</CardTitle>
            </CardHeader>
            <CardContent className={dashboardSectionTableContentClass}>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead>Products</TableHead>
                      <TableHead>Units</TableHead>
                      <TableHead>Stock Value</TableHead>
                      {snapshot.includeCost && <TableHead>Stock Cost</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {snapshot.categoryBreakdown.map((row) => (
                      <TableRow key={row.category}>
                        <TableCell className="font-medium">{row.category}</TableCell>
                        <TableCell>{row.count}</TableCell>
                        <TableCell>{row.units.toLocaleString()}</TableCell>
                        <TableCell>{formatCurrency(row.value)}</TableCell>
                        {snapshot.includeCost && (
                          <TableCell>{formatCurrency(row.cost ?? 0)}</TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card className={dashboardSectionCardClass}>
            <CardHeader>
              <CardTitle className="text-sm">
                Products ({snapshot.lines.length})
              </CardTitle>
            </CardHeader>
            <CardContent className={dashboardSectionTableContentClass}>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead className="hidden md:table-cell">SKU</TableHead>
                      <TableHead className="hidden lg:table-cell">Category</TableHead>
                      <TableHead>Stock</TableHead>
                      <TableHead className="hidden sm:table-cell">Value</TableHead>
                      <TableHead className="hidden sm:table-cell">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {snapshot.lines.map((line) => (
                      <TableRow key={`${line.sku}-${line.name}`}>
                        <TableCell className="font-medium">{line.name}</TableCell>
                        <TableCell className="hidden md:table-cell">{line.sku}</TableCell>
                        <TableCell className="hidden lg:table-cell">{line.category}</TableCell>
                        <TableCell>{line.stock.toLocaleString()}</TableCell>
                        <TableCell className="hidden sm:table-cell">
                          {formatCurrency(line.stockValue)}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          {formatStatus(line.status)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

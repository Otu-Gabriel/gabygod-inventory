"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDate } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Download,
  GitCompare,
  Loader2,
  Printer,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm/ConfirmProvider";
import { SnapshotSummaryCards } from "./SnapshotSummaryCards";
import { CombinedSnapshotSummaryCards } from "./CombinedSnapshotSummaryCards";
import {
  SnapshotInventoryTables,
  type SnapshotInventoryTablesHandle,
} from "./SnapshotInventoryTables";
import { SnapshotDetailSkeleton } from "@/components/ui/table-skeletons";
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
  categoryBreakdownTotal: number;
  salesSummary: SalesSnapshotSummary | null;
  financialSummary: FinancialSnapshotSummary | null;
  lines: InventorySnapshotLineData[];
  linesTotal: number;
  createdBy: { id: string; name: string; email: string };
}

export function SnapshotDetailClient({ snapshotId }: SnapshotDetailClientProps) {
  const router = useRouter();
  const confirm = useConfirm();
  const formatCurrency = useCurrency();
  const inventoryTablesRef = useRef<SnapshotInventoryTablesHandle>(null);
  const [loading, setLoading] = useState(true);
  const [snapshot, setSnapshot] = useState<SnapshotDetail | null>(null);
  const [compareTargetId, setCompareTargetId] = useState<string | null>(null);
  const [canDelete, setCanDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [preparingPrint, setPreparingPrint] = useState(false);
  const [expandAllForPrint, setExpandAllForPrint] = useState(false);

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

  useEffect(() => {
    const resetPrintState = () => setExpandAllForPrint(false);
    window.addEventListener("afterprint", resetPrintState);
    return () => window.removeEventListener("afterprint", resetPrintState);
  }, []);

  const compareHref = useMemo(() => {
    if (!compareTargetId) return `/snapshots/compare?from=${snapshotId}`;
    return `/snapshots/compare?from=${snapshotId}&to=${compareTargetId}`;
  }, [compareTargetId, snapshotId]);

  const handlePrint = async () => {
    setPreparingPrint(true);
    try {
      await inventoryTablesRef.current?.ensureAllLoaded();
      setExpandAllForPrint(true);
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      window.print();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to prepare print view"
      );
    } finally {
      setPreparingPrint(false);
    }
  };

  const handleDelete = async () => {
    if (!snapshot) return;
    const ok = await confirm({
      title: "Delete snapshot?",
      description: `"${snapshot.name}" will be permanently removed. This action cannot be undone.`,
      confirmLabel: "Delete",
      variant: "destructive",
    });
    if (!ok) return;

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

  const inventoryTables = (
    <SnapshotInventoryTables
      ref={inventoryTablesRef}
      snapshotId={snapshotId}
      includeCost={snapshot.includeCost}
      formatCurrency={formatCurrency}
      totalCategories={
        snapshot.categoryBreakdownTotal ?? snapshot.summary.totalCategories
      }
      totalProducts={snapshot.linesTotal ?? snapshot.summary.totalProducts}
      initialCategories={snapshot.categoryBreakdown}
      initialLines={snapshot.lines}
      expandAll={expandAllForPrint}
    />
  );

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
          <Button variant="outline" onClick={handlePrint} disabled={preparingPrint}>
            {preparingPrint ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Printer className="mr-2 h-4 w-4" />
            )}
            {preparingPrint ? "Preparing…" : "Print"}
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

          {inventoryTables}
        </>
      ) : (
        <>
          <SnapshotSummaryCards
            summary={snapshot.summary}
            includeCost={snapshot.includeCost}
            formatCurrency={formatCurrency}
          />

          {inventoryTables}
        </>
      )}
    </div>
  );
}

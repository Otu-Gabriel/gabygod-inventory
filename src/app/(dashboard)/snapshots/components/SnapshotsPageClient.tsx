"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDate } from "@/lib/utils";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Camera,
  Eye,
  GitCompare,
  Loader2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm/ConfirmProvider";
import { TakeSnapshotDialog } from "./TakeSnapshotDialog";
import { SnapshotsListSkeleton } from "@/components/ui/table-skeletons";
import {
  dashboardSectionCardClass,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import type { InventorySnapshotSummary } from "@/lib/inventory-snapshot";
import type { SalesSnapshotSummary } from "@/lib/report-snapshot";

interface SnapshotListItem {
  id: string;
  name: string;
  note: string | null;
  snapshotType: "INVENTORY" | "COMBINED";
  capturedAt: string;
  includeCost: boolean;
  periodLabel: string | null;
  summary: InventorySnapshotSummary;
  salesSummary: SalesSnapshotSummary | null;
  createdBy: { id: string; name: string; email: string };
  branch?: { id: string; name: string } | null;
  branchId?: string | null;
  _count: { lines: number };
}

function snapshotTypeLabel(type: SnapshotListItem["snapshotType"]) {
  return type === "COMBINED" ? "Business" : "Inventory";
}

function compareHref(snapshot: SnapshotListItem, snapshots: SnapshotListItem[]) {
  if (snapshot.snapshotType === "COMBINED") {
    const other = snapshots.find(
      (item) => item.snapshotType === "COMBINED" && item.id !== snapshot.id
    );
    if (other) {
      return `/snapshots/compare?from=${snapshot.id}&to=${other.id}`;
    }
    return `/snapshots/compare?from=${snapshot.id}`;
  }
  return `/snapshots/compare?from=${snapshot.id}&to=live`;
}

export function SnapshotsPageClient() {
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [snapshots, setSnapshots] = useState<SnapshotListItem[]>([]);
  const [canCreate, setCanCreate] = useState(false);
  const [canDelete, setCanDelete] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadSnapshots = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/snapshots");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to load snapshots");
      setSnapshots(data.snapshots ?? []);
      setCanCreate(Boolean(data.canCreate));
      setCanDelete(Boolean(data.canDelete));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to load snapshots"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshots();
  }, []);

  const handleDelete = async (id: string, name: string) => {
    const ok = await confirm({
      title: "Delete snapshot?",
      description: `"${name}" will be permanently removed. This action cannot be undone.`,
      confirmLabel: "Delete",
      variant: "destructive",
    });
    if (!ok) return;

    setDeletingId(id);
    try {
      const response = await fetch(`/api/snapshots/${id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to delete snapshot");
      toast.success("Snapshot deleted");
      setSnapshots((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete snapshot"
      );
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return <SnapshotsListSkeleton />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
            Report Snapshots
          </h1>
          <p className="text-muted-foreground">
            Saved business and inventory summaries.
          </p>
        </div>
        {canCreate && (
          <TakeSnapshotDialog kind="inventory" onCreated={() => loadSnapshots()}>
            <Button className="w-full sm:w-auto">
              <Camera className="mr-2 h-4 w-4" />
              Take inventory snapshot
            </Button>
          </TakeSnapshotDialog>
        )}
      </div>

      <Card className={dashboardSectionCardClass}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Saved snapshots</CardTitle>
        </CardHeader>
        <CardContent className={dashboardSectionTableContentClass}>
          {snapshots.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              <p>No snapshots yet.</p>
              {canCreate && (
                <p className="mt-1 text-sm">
                  Take a business snapshot from Reports or an inventory snapshot here.
                </p>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden sm:table-cell">Type</TableHead>
                    <TableHead className="hidden md:table-cell">Captured</TableHead>
                    <TableHead className="hidden lg:table-cell">Taken by</TableHead>
                    <TableHead className="hidden xl:table-cell">Period / scope</TableHead>
                    <TableHead>Stock on Hand</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {snapshots.map((snapshot) => (
                    <TableRow key={snapshot.id}>
                      <TableCell>
                        <div className="font-medium">{snapshot.name}</div>
                        {snapshot.note ? (
                          <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                            {snapshot.note}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <Badge variant="secondary">
                          {snapshotTypeLabel(snapshot.snapshotType)}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {formatDate(snapshot.capturedAt)}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {snapshot.createdBy.name}
                      </TableCell>
                      <TableCell className="hidden max-w-[220px] truncate xl:table-cell">
                        <span className="block truncate">
                          {snapshot.branch?.name ?? "All branches"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {snapshot.snapshotType === "COMBINED"
                            ? snapshot.periodLabel ?? "—"
                            : `${snapshot._count.lines} products`}
                        </span>
                      </TableCell>
                      <TableCell>
                        {snapshot.summary.totalStockOnHand.toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" asChild title="View">
                            <Link href={`/snapshots/${snapshot.id}`}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                          <Button variant="ghost" size="icon" asChild title="Compare">
                            <Link href={compareHref(snapshot, snapshots)}>
                              <GitCompare className="h-4 w-4" />
                            </Link>
                          </Button>
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Delete"
                              disabled={deletingId === snapshot.id}
                              onClick={() => handleDelete(snapshot.id, snapshot.name)}
                            >
                              {deletingId === snapshot.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4 text-destructive" />
                              )}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

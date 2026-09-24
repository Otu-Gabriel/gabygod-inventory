"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { formatDate } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Printer } from "lucide-react";
import { toast } from "sonner";
import {
  SnapshotCompareSkeleton,
} from "@/components/ui/table-skeletons";
import {
  dashboardSectionCardClass,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import type { SnapshotSummaryDelta } from "@/lib/inventory-snapshot-compare";
import type { CombinedMetricDelta } from "@/lib/combined-snapshot-compare";

interface SnapshotOption {
  id: string;
  name: string;
  capturedAt: string;
  snapshotType: "INVENTORY" | "COMBINED";
}

function formatDelta(
  value: number | null,
  isCurrency: boolean,
  isPercent: boolean,
  formatCurrency: (n: number) => string
) {
  if (value == null || value === 0) return "—";
  const prefix = value > 0 ? "+" : "";
  if (isPercent) return `${prefix}${value.toFixed(2)}%`;
  return isCurrency
    ? `${prefix}${formatCurrency(value)}`
    : `${prefix}${value.toLocaleString()}`;
}

function deltaClass(value: number | null) {
  if (value == null || value === 0) return "text-muted-foreground";
  return value > 0
    ? "text-emerald-700 dark:text-emerald-300"
    : "text-red-600 dark:text-red-400";
}

function renderValue(
  value: number | null,
  isCurrency: boolean,
  isPercent: boolean,
  formatCurrency: (n: number) => string
) {
  if (value == null) return "—";
  if (isPercent) return `${value.toFixed(2)}%`;
  return isCurrency ? formatCurrency(value) : value.toLocaleString();
}

export function SnapshotCompareClient() {
  const searchParams = useSearchParams();
  const formatCurrency = useCurrency();
  const [snapshots, setSnapshots] = useState<SnapshotOption[]>([]);
  const [listLoaded, setListLoaded] = useState(false);
  const [fromId, setFromId] = useState(searchParams.get("from") ?? "");
  const [toId, setToId] = useState(searchParams.get("to") ?? "");
  const [loading, setLoading] = useState(false);
  const [comparison, setComparison] = useState<any>(null);
  const [compareKind, setCompareKind] = useState<"inventory" | "combined" | null>(
    null
  );
  const [includeCost, setIncludeCost] = useState(false);

  useEffect(() => {
    fetch("/api/snapshots")
      .then((res) => res.json())
      .then((data) => {
        setSnapshots(
          (data.snapshots ?? []).map(
            (item: SnapshotOption & { snapshotType: SnapshotOption["snapshotType"] }) => ({
              id: item.id,
              name: item.name,
              capturedAt: item.capturedAt,
              snapshotType: item.snapshotType,
            })
          )
        );
      })
      .catch(() => toast.error("Failed to load snapshot list"))
      .finally(() => setListLoaded(true));
  }, []);

  const fromSnapshot = useMemo(
    () => snapshots.find((item) => item.id === fromId),
    [fromId, snapshots]
  );

  const compareMode: "inventory" | "combined" | null = fromSnapshot
    ? fromSnapshot.snapshotType === "COMBINED"
      ? "combined"
      : "inventory"
    : null;

  const snapshotOptions = useMemo(() => {
    if (compareMode === "combined") {
      return snapshots.filter((item) => item.snapshotType === "COMBINED");
    }
    return [
      {
        id: "live",
        name: "Current inventory",
        capturedAt: new Date().toISOString(),
        snapshotType: "INVENTORY" as const,
      },
      ...snapshots.filter((item) => item.snapshotType === "INVENTORY"),
    ];
  }, [compareMode, snapshots]);

  useEffect(() => {
    if (!listLoaded || !fromId) return;

    if (compareMode === "combined") {
      if (toId === "live" || snapshots.find((s) => s.id === toId)?.snapshotType !== "COMBINED") {
        const other = snapshots.find(
          (item) => item.snapshotType === "COMBINED" && item.id !== fromId
        );
        if (other) setToId(other.id);
      }
      return;
    }

    if (!toId) setToId("live");
  }, [compareMode, fromId, listLoaded, snapshots, toId]);

  useEffect(() => {
    if (!fromId || !toId || fromId === toId) {
      setComparison(null);
      setCompareKind(null);
      return;
    }

    const loadComparison = async () => {
      setLoading(true);
      try {
        const response = await fetch(
          `/api/snapshots/compare?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`
        );
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Failed to compare snapshots");
        }
        setComparison(data.comparison);
        setCompareKind(data.compareKind ?? "inventory");
        setIncludeCost(Boolean(data.includeCost));
      } catch (error) {
        setComparison(null);
        setCompareKind(null);
        toast.error(
          error instanceof Error ? error.message : "Failed to compare snapshots"
        );
      } finally {
        setLoading(false);
      }
    };

    loadComparison();
  }, [fromId, toId]);

  const changedLines = useMemo(
    () =>
      comparison?.lineDeltas?.filter(
        (line: { changeType: string }) => line.changeType !== "unchanged"
      ) ?? [],
    [comparison]
  );

  if (!listLoaded) {
    return <SnapshotCompareSkeleton />;
  }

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
              Compare snapshots
            </h1>
            <p className="text-sm text-muted-foreground">
              {compareMode === "combined"
                ? "Business snapshot summary changes."
                : "Inventory stock and value changes."}
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={() => window.print()} className="w-fit">
          <Printer className="mr-2 h-4 w-4" />
          Print
        </Button>
      </div>

      <Card className={`${dashboardSectionCardClass} print:hidden`}>
        <CardHeader>
          <CardTitle className="text-sm">Select snapshots</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">From</label>
            <Select value={fromId} onValueChange={setFromId}>
              <SelectTrigger>
                <SelectValue placeholder="Select snapshot" />
              </SelectTrigger>
              <SelectContent>
                {snapshots.map((option) => (
                  <SelectItem key={`from-${option.id}`} value={option.id}>
                    {option.snapshotType === "COMBINED" ? "Business · " : ""}
                    {option.name} · {formatDate(option.capturedAt)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">To</label>
            <Select value={toId} onValueChange={setToId}>
              <SelectTrigger>
                <SelectValue placeholder="Select snapshot" />
              </SelectTrigger>
              <SelectContent>
                {snapshotOptions.map((option) => (
                  <SelectItem key={`to-${option.id}`} value={option.id}>
                    {option.id === "live"
                      ? option.name
                      : `${option.snapshotType === "COMBINED" ? "Business · " : ""}${option.name} · ${formatDate(option.capturedAt)}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <Card className={dashboardSectionCardClass}>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Comparing…
          </CardContent>
        </Card>
      ) : !comparison ? (
        <Card className={dashboardSectionCardClass}>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Choose two different snapshots to compare.
          </CardContent>
        </Card>
      ) : compareKind === "combined" ? (
        <>
          <div className="hidden border-b border-border pb-4 print:block">
            <h1 className="text-xl font-bold">Snapshot comparison</h1>
            <p className="text-sm text-muted-foreground">
              {comparison.from.name} → {comparison.to.name}
            </p>
          </div>

          {comparison.sections.map(
            (section: { title: string; deltas: CombinedMetricDelta[] }) => (
              <Card key={section.title} className={dashboardSectionCardClass}>
                <CardHeader>
                  <CardTitle className="text-sm">{section.title}</CardTitle>
                </CardHeader>
                <CardContent className={dashboardSectionTableContentClass}>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Metric</TableHead>
                          <TableHead>From</TableHead>
                          <TableHead>To</TableHead>
                          <TableHead>Change</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {section.deltas.map((row) => {
                          if (
                            !includeCost &&
                            (row.key === "totalStockCost" ||
                              row.key === "totalStockProfit" ||
                              row.key === "totalCost" ||
                              row.key === "grossProfit" ||
                              row.key === "profitMargin" ||
                              row.key === "totalExpenses" ||
                              row.key === "netProfit" ||
                              row.key === "netMargin")
                          ) {
                            return null;
                          }
                          return (
                            <TableRow key={`${section.title}-${row.key}`}>
                              <TableCell className="font-medium">{row.label}</TableCell>
                              <TableCell>
                                {renderValue(
                                  row.from,
                                  Boolean(row.isCurrency),
                                  Boolean(row.isPercent),
                                  formatCurrency
                                )}
                              </TableCell>
                              <TableCell>
                                {renderValue(
                                  row.to,
                                  Boolean(row.isCurrency),
                                  Boolean(row.isPercent),
                                  formatCurrency
                                )}
                              </TableCell>
                              <TableCell className={deltaClass(row.delta)}>
                                {formatDelta(
                                  row.delta,
                                  Boolean(row.isCurrency),
                                  Boolean(row.isPercent),
                                  formatCurrency
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            )
          )}
        </>
      ) : (
        <>
          <div className="hidden border-b border-border pb-4 print:block">
            <h1 className="text-xl font-bold">Snapshot comparison</h1>
            <p className="text-sm text-muted-foreground">
              {comparison.from.name} → {comparison.to.name}
            </p>
          </div>

          <Card className={dashboardSectionCardClass}>
            <CardHeader>
              <CardTitle className="text-sm">
                {comparison.from.name} → {comparison.to.name}
              </CardTitle>
            </CardHeader>
            <CardContent className={dashboardSectionTableContentClass}>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Metric</TableHead>
                      <TableHead>From</TableHead>
                      <TableHead>To</TableHead>
                      <TableHead>Change</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {comparison.summaryDeltas.map((row: SnapshotSummaryDelta) => {
                      if (
                        !includeCost &&
                        (row.key === "totalStockCost" ||
                          row.key === "totalStockProfit")
                      ) {
                        return null;
                      }
                      return (
                        <TableRow key={row.key}>
                          <TableCell className="font-medium">{row.label}</TableCell>
                          <TableCell>
                            {row.from == null
                              ? "—"
                              : row.isCurrency
                                ? formatCurrency(row.from)
                                : row.from.toLocaleString()}
                          </TableCell>
                          <TableCell>
                            {row.to == null
                              ? "—"
                              : row.isCurrency
                                ? formatCurrency(row.to)
                                : row.to.toLocaleString()}
                          </TableCell>
                          <TableCell className={deltaClass(row.delta)}>
                            {formatDelta(
                              row.delta,
                              Boolean(row.isCurrency),
                              false,
                              formatCurrency
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card className={dashboardSectionCardClass}>
            <CardHeader>
              <CardTitle className="text-sm">Category changes</CardTitle>
            </CardHeader>
            <CardContent className={dashboardSectionTableContentClass}>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead>Value change</TableHead>
                      <TableHead>Units change</TableHead>
                      <TableHead>Products change</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {comparison.categoryDeltas.map(
                      (row: {
                        category: string;
                        valueDelta: number;
                        unitsDelta: number;
                        countDelta: number;
                      }) => (
                        <TableRow key={row.category}>
                          <TableCell className="font-medium">{row.category}</TableCell>
                          <TableCell className={deltaClass(row.valueDelta)}>
                            {formatDelta(row.valueDelta, true, false, formatCurrency)}
                          </TableCell>
                          <TableCell className={deltaClass(row.unitsDelta)}>
                            {formatDelta(row.unitsDelta, false, false, formatCurrency)}
                          </TableCell>
                          <TableCell className={deltaClass(row.countDelta)}>
                            {formatDelta(row.countDelta, false, false, formatCurrency)}
                          </TableCell>
                        </TableRow>
                      )
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card className={dashboardSectionCardClass}>
            <CardHeader>
              <CardTitle className="text-sm">
                Product changes ({changedLines.length})
              </CardTitle>
            </CardHeader>
            <CardContent className={dashboardSectionTableContentClass}>
              {changedLines.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No product-level changes.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead>Change</TableHead>
                        <TableHead>Stock</TableHead>
                        <TableHead>Value change</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {changedLines.map(
                        (line: {
                          key: string;
                          name: string;
                          sku: string;
                          changeType: string;
                          fromStock: number | null;
                          toStock: number | null;
                          valueDelta: number | null;
                        }) => (
                          <TableRow key={line.key}>
                            <TableCell>
                              <div className="font-medium">{line.name}</div>
                              <div className="text-xs text-muted-foreground">{line.sku}</div>
                            </TableCell>
                            <TableCell className="capitalize">{line.changeType}</TableCell>
                            <TableCell>
                              {(line.fromStock ?? 0).toLocaleString()} →{" "}
                              {(line.toStock ?? 0).toLocaleString()}
                            </TableCell>
                            <TableCell className={deltaClass(line.valueDelta)}>
                              {formatDelta(
                                line.valueDelta,
                                true,
                                false,
                                formatCurrency
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

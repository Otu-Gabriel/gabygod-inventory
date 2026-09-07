"use client";

import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useState,
} from "react";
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
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import {
  dashboardSectionCardClass,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import {
  SNAPSHOT_CATEGORY_PAGE_SIZE,
  SNAPSHOT_LINES_PAGE_SIZE,
} from "@/lib/snapshot-pagination";
import type {
  InventorySnapshotCategoryRow,
  InventorySnapshotLineData,
} from "@/lib/inventory-snapshot";

function formatStatus(status: string) {
  return status
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export interface SnapshotInventoryTablesHandle {
  ensureAllLoaded: () => Promise<void>;
}

interface SnapshotInventoryTablesProps {
  snapshotId: string;
  includeCost: boolean;
  formatCurrency: (value: number) => string;
  totalCategories: number;
  totalProducts: number;
  initialCategories: InventorySnapshotCategoryRow[];
  initialLines: InventorySnapshotLineData[];
  /** When true, expand visible rows to everything loaded (used for print). */
  expandAll?: boolean;
}

export const SnapshotInventoryTables = forwardRef<
  SnapshotInventoryTablesHandle,
  SnapshotInventoryTablesProps
>(function SnapshotInventoryTables(
  {
    snapshotId,
    includeCost,
    formatCurrency,
    totalCategories,
    totalProducts,
    initialCategories,
    initialLines,
    expandAll = false,
  },
  ref
) {
  const [categories, setCategories] =
    useState<InventorySnapshotCategoryRow[]>(initialCategories);
  const [lines, setLines] =
    useState<InventorySnapshotLineData[]>(initialLines);
  const [visibleCategoryCount, setVisibleCategoryCount] = useState(
    Math.min(SNAPSHOT_CATEGORY_PAGE_SIZE, initialCategories.length)
  );
  const [visibleLineCount, setVisibleLineCount] = useState(
    Math.min(SNAPSHOT_LINES_PAGE_SIZE, initialLines.length)
  );
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [loadingLines, setLoadingLines] = useState(false);

  const fetchChunk = useCallback(
    async (params: {
      categoriesOffset: number;
      categoriesLimit: number;
      linesOffset: number;
      linesLimit: number;
    }) => {
      const search = new URLSearchParams({
        categoriesOffset: String(params.categoriesOffset),
        categoriesLimit: String(params.categoriesLimit),
        linesOffset: String(params.linesOffset),
        linesLimit: String(params.linesLimit),
      });
      const response = await fetch(`/api/snapshots/${snapshotId}?${search}`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to load snapshot data");
      }
      return data.snapshot as {
        categoryBreakdown: InventorySnapshotCategoryRow[];
        lines: InventorySnapshotLineData[];
      };
    },
    [snapshotId]
  );

  const ensureAllCategoriesLoaded = useCallback(async () => {
    if (categories.length >= totalCategories) return;

    setLoadingCategories(true);
    try {
      let offset = categories.length;
      const merged = [...categories];

      while (offset < totalCategories) {
        const chunk = await fetchChunk({
          categoriesOffset: offset,
          categoriesLimit: SNAPSHOT_CATEGORY_PAGE_SIZE,
          linesOffset: 0,
          linesLimit: 0,
        });
        if (!chunk.categoryBreakdown.length) break;
        merged.push(...chunk.categoryBreakdown);
        offset += chunk.categoryBreakdown.length;
      }

      setCategories(merged);
    } finally {
      setLoadingCategories(false);
    }
  }, [categories, fetchChunk, totalCategories]);

  const ensureAllLinesLoaded = useCallback(async () => {
    if (lines.length >= totalProducts) return;

    setLoadingLines(true);
    try {
      let offset = lines.length;
      const merged = [...lines];

      while (offset < totalProducts) {
        const chunk = await fetchChunk({
          categoriesOffset: 0,
          categoriesLimit: 0,
          linesOffset: offset,
          linesLimit: SNAPSHOT_LINES_PAGE_SIZE,
        });
        if (!chunk.lines.length) break;
        merged.push(...chunk.lines);
        offset += chunk.lines.length;
      }

      setLines(merged);
    } finally {
      setLoadingLines(false);
    }
  }, [fetchChunk, lines, totalProducts]);

  useImperativeHandle(
    ref,
    () => ({
      ensureAllLoaded: async () => {
        await Promise.all([ensureAllCategoriesLoaded(), ensureAllLinesLoaded()]);
        setVisibleCategoryCount(totalCategories);
        setVisibleLineCount(totalProducts);
      },
    }),
    [
      ensureAllCategoriesLoaded,
      ensureAllLinesLoaded,
      totalCategories,
      totalProducts,
    ]
  );

  const effectiveCategoryCount = expandAll
    ? categories.length
    : visibleCategoryCount;
  const effectiveLineCount = expandAll ? lines.length : visibleLineCount;

  const visibleCategories = categories.slice(0, effectiveCategoryCount);
  const visibleLines = lines.slice(0, effectiveLineCount);

  const canViewMoreCategories =
    !expandAll &&
    (effectiveCategoryCount < categories.length ||
      categories.length < totalCategories);
  const canViewLessCategories =
    !expandAll && effectiveCategoryCount > SNAPSHOT_CATEGORY_PAGE_SIZE;

  const canViewMoreLines =
    !expandAll &&
    (effectiveLineCount < lines.length || lines.length < totalProducts);
  const canViewLessLines =
    !expandAll && effectiveLineCount > SNAPSHOT_LINES_PAGE_SIZE;

  const handleViewMoreCategories = async () => {
    const nextVisible = visibleCategoryCount + SNAPSHOT_CATEGORY_PAGE_SIZE;

    if (nextVisible > categories.length && categories.length < totalCategories) {
      setLoadingCategories(true);
      try {
        const chunk = await fetchChunk({
          categoriesOffset: categories.length,
          categoriesLimit: SNAPSHOT_CATEGORY_PAGE_SIZE,
          linesOffset: 0,
          linesLimit: 0,
        });
        setCategories((prev) => [...prev, ...chunk.categoryBreakdown]);
      } finally {
        setLoadingCategories(false);
      }
    }

    setVisibleCategoryCount(
      Math.min(nextVisible, totalCategories)
    );
  };

  const handleViewLessCategories = () => {
    setVisibleCategoryCount(SNAPSHOT_CATEGORY_PAGE_SIZE);
  };

  const handleViewMoreLines = async () => {
    const nextVisible = visibleLineCount + SNAPSHOT_LINES_PAGE_SIZE;

    if (nextVisible > lines.length && lines.length < totalProducts) {
      setLoadingLines(true);
      try {
        const chunk = await fetchChunk({
          categoriesOffset: 0,
          categoriesLimit: 0,
          linesOffset: lines.length,
          linesLimit: SNAPSHOT_LINES_PAGE_SIZE,
        });
        setLines((prev) => [...prev, ...chunk.lines]);
      } finally {
        setLoadingLines(false);
      }
    }

    setVisibleLineCount(Math.min(nextVisible, totalProducts));
  };

  const handleViewLessLines = () => {
    setVisibleLineCount(SNAPSHOT_LINES_PAGE_SIZE);
  };

  return (
    <>
      <Card className={dashboardSectionCardClass}>
        <CardHeader>
          <CardTitle className="text-sm">
            By category ({totalCategories}{" "}
            {totalCategories === 1 ? "category" : "categories"})
          </CardTitle>
          {!expandAll && visibleCategories.length < totalCategories ? (
            <p className="text-xs text-muted-foreground">
              Showing {visibleCategories.length} of {totalCategories}
            </p>
          ) : null}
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
                  {includeCost && <TableHead>Stock Cost</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleCategories.map((row) => (
                  <TableRow key={row.category}>
                    <TableCell className="font-medium">{row.category}</TableCell>
                    <TableCell>{row.count}</TableCell>
                    <TableCell>{row.units.toLocaleString()}</TableCell>
                    <TableCell>{formatCurrency(row.value)}</TableCell>
                    {includeCost && (
                      <TableCell>{formatCurrency(row.cost ?? 0)}</TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {!expandAll && (canViewMoreCategories || canViewLessCategories) ? (
            <div className="mt-3 flex flex-wrap gap-2 print:hidden">
              {canViewMoreCategories && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleViewMoreCategories}
                  disabled={loadingCategories}
                >
                  {loadingCategories ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <ChevronDown className="mr-2 h-4 w-4" />
                  )}
                  View more
                </Button>
              )}
              {canViewLessCategories && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleViewLessCategories}
                >
                  <ChevronUp className="mr-2 h-4 w-4" />
                  View less
                </Button>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className={dashboardSectionCardClass}>
        <CardHeader>
          <CardTitle className="text-sm">
            Products ({totalProducts}{" "}
            {totalProducts === 1 ? "product" : "products"})
          </CardTitle>
          {!expandAll && visibleLines.length < totalProducts ? (
            <p className="text-xs text-muted-foreground">
              Showing {visibleLines.length} of {totalProducts}
            </p>
          ) : null}
        </CardHeader>
        <CardContent className={dashboardSectionTableContentClass}>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="hidden md:table-cell print:table-cell">
                    SKU
                  </TableHead>
                  <TableHead className="hidden lg:table-cell print:table-cell">
                    Category
                  </TableHead>
                  <TableHead>Stock</TableHead>
                  <TableHead className="hidden sm:table-cell print:table-cell">
                    Value
                  </TableHead>
                  <TableHead className="hidden sm:table-cell print:table-cell">
                    Status
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleLines.map((line) => (
                  <TableRow key={`${line.sku}-${line.name}`}>
                    <TableCell className="font-medium">{line.name}</TableCell>
                    <TableCell className="hidden md:table-cell print:table-cell">
                      {line.sku}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell print:table-cell">
                      {line.category}
                    </TableCell>
                    <TableCell>{line.stock.toLocaleString()}</TableCell>
                    <TableCell className="hidden sm:table-cell print:table-cell">
                      {formatCurrency(line.stockValue)}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell print:table-cell">
                      {formatStatus(line.status)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {!expandAll && (canViewMoreLines || canViewLessLines) ? (
            <div className="mt-3 flex flex-wrap gap-2 print:hidden">
              {canViewMoreLines && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleViewMoreLines}
                  disabled={loadingLines}
                >
                  {loadingLines ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <ChevronDown className="mr-2 h-4 w-4" />
                  )}
                  View more
                </Button>
              )}
              {canViewLessLines && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleViewLessLines}
                >
                  <ChevronUp className="mr-2 h-4 w-4" />
                  View less
                </Button>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
});

import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  dashboardKpiCardClass,
  dashboardKpiCardContentClass,
  dashboardKpiCardHeaderClass,
  dashboardPageHeaderActionsClass,
  dashboardPageHeaderClass,
  dashboardSectionCardClass,
  dashboardSectionCardHeaderClass,
  dashboardSectionCardHeaderPadding,
  dashboardSectionChartContentClass,
  dashboardSectionTableContentClass,
  dashboardSettingsTabContentClass,
  dashboardTableCardHeaderClass,
  dashboardFilteredTableContentClass,
  dashboardKpiGridClass,
  dashboardTabsListClass,
  dashboardChartHeight,
} from "@/lib/dashboard-card";
import {
  REPORT_CHART_HEIGHT,
  reportSalesMetricGridClass,
} from "@/lib/reports-chart";

const CELL_WIDTH_ROTATION = [
  "w-[88%]",
  "w-[72%]",
  "w-[92%]",
  "w-[65%]",
  "w-[80%]",
  "w-[76%]",
  "w-[84%]",
  "w-[70%]",
  "w-[90%]",
];

export type DataTableSkeletonSize = "default" | "compact";

export function DataTableSkeleton({
  columnCount,
  rowCount = 8,
  className,
  size = "default",
  columnLabels,
}: {
  columnCount: number;
  rowCount?: number;
  className?: string;
  size?: DataTableSkeletonSize;
  /** When length matches `columnCount`, real headers are shown; body stays skeleton. */
  columnLabels?: string[];
}) {
  const headClass =
    size === "compact"
      ? "h-8 px-2 py-2 text-left text-xs font-semibold text-foreground sm:px-3"
      : "font-semibold text-foreground";
  const cellClass =
    size === "compact" ? "px-2 py-1.5 text-xs sm:px-3" : undefined;

  const showLabels = columnLabels && columnLabels.length === columnCount;

  return (
    <div className="w-full" aria-busy="true" aria-label="Loading table">
      <Table className={className}>
        <TableHeader>
          <TableRow>
            {showLabels
              ? columnLabels!.map((label, i) => (
                  <TableHead key={i} className={headClass}>
                    {label}
                  </TableHead>
                ))
              : Array.from({ length: columnCount }).map((_, i) => (
                  <TableHead key={i} className={headClass}>
                    <Skeleton
                      className={cn(
                        "h-4 max-w-[120px]",
                        size === "compact" ? "max-w-[72px]" : undefined,
                      )}
                      style={{ width: `${48 + (i % 5) * 12}%` }}
                    />
                  </TableHead>
                ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rowCount }).map((_, ri) => (
            <TableRow key={ri}>
              {Array.from({ length: columnCount }).map((_, ci) => (
                <TableCell key={ci} className={cellClass}>
                  <Skeleton
                    className={cn(
                      "h-4",
                      CELL_WIDTH_ROTATION[
                        (ri + ci) % CELL_WIDTH_ROTATION.length
                      ],
                    )}
                  />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export type TablePageToolbarVariant =
  | "simple"
  | "inventory"
  | "filters"
  | "employee";

function ToolbarSkeleton({ variant }: { variant: TablePageToolbarVariant }) {
  switch (variant) {
    case "inventory":
      return (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-2">
            <Skeleton className="h-7 w-36" />
            <Skeleton className="h-4 w-full max-w-xl" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-10 w-28" />
            <Skeleton className="h-10 w-28" />
            <Skeleton className="h-10 w-28" />
            <Skeleton className="h-10 w-36" />
          </div>
        </div>
      );
    case "filters":
      return (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-7 w-44" />
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Skeleton className="h-10 w-full sm:w-64 sm:flex-1 sm:min-w-[180px]" />
            <Skeleton className="h-10 w-full sm:w-48" />
            <Skeleton className="h-10 w-full sm:w-36" />
            <Skeleton className="h-10 w-full sm:w-36" />
            <Skeleton className="h-10 w-full sm:w-36" />
          </div>
        </div>
      );
    case "employee":
      return (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-10 w-full max-w-64" />
        </div>
      );
    case "simple":
    default:
      return (
        <div className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-9 w-28" />
        </div>
      );
  }
}

export function TablePageSkeleton({
  columnCount,
  rowCount = 10,
  toolbar = "simple",
  cardClassName,
  columnLabels,
}: {
  columnCount: number;
  rowCount?: number;
  toolbar?: TablePageToolbarVariant;
  cardClassName?: string;
  columnLabels?: string[];
}) {
  return (
    <Card
      className={cn(dashboardSectionCardClass, cardClassName)}
      aria-busy="true"
      aria-label="Loading"
    >
      <CardHeader
        className={cn(
          (toolbar === "inventory" || toolbar === "filters") &&
            dashboardTableCardHeaderClass,
          (toolbar === "simple" || toolbar === "employee") &&
            dashboardSectionCardHeaderClass,
        )}
      >
        <ToolbarSkeleton variant={toolbar} />
      </CardHeader>
      <CardContent
        className={cn(
          toolbar === "inventory" || toolbar === "filters"
            ? dashboardFilteredTableContentClass
            : dashboardSectionTableContentClass,
          toolbar === "filters" && "relative",
        )}
      >
        <DataTableSkeleton
          columnCount={columnCount}
          rowCount={rowCount}
          columnLabels={columnLabels}
        />
      </CardContent>
    </Card>
  );
}

export function CardTableSkeleton({
  columnCount,
  rowCount = 8,
  className,
  columnLabels,
}: {
  columnCount: number;
  rowCount?: number;
  className?: string;
  columnLabels?: string[];
}) {
  return (
    <Card
      className={cn(dashboardSectionCardClass, className)}
      aria-busy="true"
      aria-label="Loading"
    >
      <CardContent className={cn(dashboardSectionTableContentClass, "pt-6")}>
        <DataTableSkeleton
          columnCount={columnCount}
          rowCount={rowCount}
          columnLabels={columnLabels}
        />
      </CardContent>
    </Card>
  );
}

/** Compact KPI row used above sales / customers / users lists */
export function StatCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className={dashboardKpiGridClass}
      aria-busy="true"
      aria-label="Loading statistics"
    >
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className={dashboardKpiCardClass}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <Skeleton className="h-4 w-28 max-w-[70%]" />
            <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <Skeleton className="h-8 w-32" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function DrawerKpiTileSkeleton({ area }: { area: string }) {
  return (
    <Card className={cn(dashboardKpiCardClass, "min-h-0", area)}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 px-2 pb-0 pt-1.5">
        <Skeleton className="h-3 w-24 max-w-[70%]" />
        <Skeleton className="h-5 w-5 shrink-0 rounded-md" />
      </CardHeader>
      <CardContent className="px-2 pb-1.5 pt-0">
        <Skeleton className="h-5 w-24" />
      </CardContent>
    </Card>
  );
}

export function DashboardDrawerStatsSkeleton({
  hasProfit = true,
}: {
  hasProfit?: boolean;
}) {
  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-2 gap-1.5 md:grid-cols-4 md:grid-rows-2",
        hasProfit
          ? "[grid-template-areas:'rev_orders'_'first_profit'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'first_profit_drawer_drawer']"
          : "[grid-template-areas:'rev_orders'_'first_first'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'first_first_drawer_drawer']",
      )}
      aria-busy="true"
      aria-label="Loading statistics"
    >
      <DrawerKpiTileSkeleton area="[grid-area:rev]" />
      <DrawerKpiTileSkeleton area="[grid-area:orders]" />
      <DrawerKpiTileSkeleton area="[grid-area:first]" />
      {hasProfit ? <DrawerKpiTileSkeleton area="[grid-area:profit]" /> : null}
      <Card
        className={cn(
          dashboardKpiCardClass,
          "min-h-[10.5rem] h-full justify-between overflow-hidden [grid-area:drawer]",
        )}
      >
        <CardHeader className={dashboardKpiCardHeaderClass}>
          <Skeleton className="h-4 w-40" />
        </CardHeader>
        <CardContent
          className={cn(
            dashboardKpiCardContentClass,
            "flex min-h-0 flex-1 flex-col",
          )}
        >
          <Skeleton className="h-6 w-32" />
          <Skeleton className="mt-1 h-3 w-56 max-w-full" />
          <div className="mt-auto flex min-h-0 items-center gap-2 pt-0.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="h-[6.5rem] w-[6.5rem] shrink-0 rounded-full sm:h-[7.5rem] sm:w-[7.5rem]" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function DashboardPageHeaderSkeleton({
  showAction = false,
}: {
  showAction?: boolean;
}) {
  return (
    <div className={dashboardPageHeaderClass}>
      <div className="min-w-0 space-y-2">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-3.5 w-64 max-w-full" />
      </div>
      {showAction ? (
        <div className={dashboardPageHeaderActionsClass}>
          <Skeleton className="h-10 w-full sm:w-36" />
        </div>
      ) : null}
    </div>
  );
}

export function DashboardListPageSkeleton({
  summaryCards = 0,
  showHeaderAction = false,
  toolbar = "simple",
  columnCount,
  columnLabels,
  rowCount = 10,
}: {
  summaryCards?: number;
  showHeaderAction?: boolean;
  toolbar?: TablePageToolbarVariant;
  columnCount: number;
  columnLabels?: string[];
  rowCount?: number;
}) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading page">
      <DashboardPageHeaderSkeleton showAction={showHeaderAction} />
      {summaryCards > 0 ? <StatCardsSkeleton count={summaryCards} /> : null}
      <TablePageSkeleton
        columnCount={columnCount}
        rowCount={rowCount}
        toolbar={toolbar}
        columnLabels={columnLabels}
      />
    </div>
  );
}

export function DashboardHomeSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading dashboard">
      <DashboardPageHeaderSkeleton />
      <div
        className="grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4 md:grid-rows-3 [grid-template-areas:'rev_orders'_'aov_profit'_'exp_net'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'aov_profit_drawer_drawer'_'exp_net_drawer_drawer']"
        aria-hidden
      >
        <Card className={cn(dashboardKpiCardClass, "[grid-area:rev]")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <Skeleton className="h-4 w-28 max-w-[70%]" />
            <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <Skeleton className="h-8 w-32" />
          </CardContent>
        </Card>
        <Card className={cn(dashboardKpiCardClass, "[grid-area:orders]")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <Skeleton className="h-4 w-28 max-w-[70%]" />
            <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <Skeleton className="h-8 w-32" />
          </CardContent>
        </Card>
        <Card className={cn(dashboardKpiCardClass, "[grid-area:aov]")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <Skeleton className="h-4 w-28 max-w-[70%]" />
            <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <Skeleton className="h-8 w-32" />
          </CardContent>
        </Card>
        <Card className={cn(dashboardKpiCardClass, "[grid-area:profit]")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <Skeleton className="h-4 w-28 max-w-[70%]" />
            <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <Skeleton className="h-8 w-32" />
          </CardContent>
        </Card>
        <Card className={cn(dashboardKpiCardClass, "[grid-area:exp]")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <Skeleton className="h-4 w-28 max-w-[70%]" />
            <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <Skeleton className="h-8 w-32" />
          </CardContent>
        </Card>
        <Card className={cn(dashboardKpiCardClass, "[grid-area:net]")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <Skeleton className="h-4 w-28 max-w-[70%]" />
            <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <Skeleton className="h-8 w-32" />
          </CardContent>
        </Card>
        <Card
          className={cn(
            dashboardKpiCardClass,
            "min-h-[14.5rem] h-full justify-between overflow-hidden [grid-area:drawer]",
          )}
        >
          <div className="rounded-t-lg border-b border-border bg-muted/70 px-2.5 py-2 dark:bg-secondary">
            <Skeleton className="h-3 w-28" />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <Skeleton className="h-5 w-24 rounded-md" />
              <Skeleton className="h-5 w-28 rounded-md" />
              <Skeleton className="h-5 w-24 rounded-md" />
            </div>
          </div>
          <CardContent
            className={cn(
              dashboardKpiCardContentClass,
              "flex min-h-0 flex-1 flex-col px-2.5 pb-2 pt-1.5",
            )}
          >
            <div className="flex min-h-0 flex-1 items-stretch gap-2">
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <div className="w-fit rounded-md bg-emerald-500/10 px-1.5 py-0.5 ring-1 ring-inset ring-emerald-500/15 dark:bg-emerald-500/10">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="mt-0.5 h-5 w-20" />
                  <Skeleton className="mt-0.5 h-3 w-20" />
                </div>
                <div className="mt-auto flex min-h-0 flex-1 items-center gap-1.5 pt-1">
                  <div className="min-w-0 flex-1 space-y-1">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-3 w-12" />
                  </div>
                  <Skeleton className="h-[5.75rem] w-[5.75rem] shrink-0 rounded-full sm:h-[6.75rem] sm:w-[6.75rem]" />
                </div>
              </div>
              <div className="my-auto h-[4.25rem] w-px shrink-0 bg-border/70 sm:h-[5.25rem]" />
              <div className="flex min-h-0 min-w-0 flex-1 flex-col items-end">
                <div className="w-fit rounded-md bg-primary/15 px-1.5 py-0.5 ring-1 ring-inset ring-primary/20 dark:bg-primary/25">
                  <Skeleton className="ml-auto h-3 w-20" />
                  <Skeleton className="ml-auto mt-0.5 h-5 w-20" />
                  <Skeleton className="ml-auto mt-0.5 h-3 w-16" />
                </div>
                <div className="mt-auto flex min-h-0 flex-1 flex-row-reverse items-center gap-1.5 pt-1">
                  <div className="min-w-0 flex-1 space-y-1">
                    <Skeleton className="ml-auto h-3 w-16" />
                    <Skeleton className="ml-auto h-3 w-12" />
                  </div>
                  <Skeleton className="h-[5.75rem] w-[5.75rem] shrink-0 rounded-full sm:h-[6.75rem] sm:w-[6.75rem]" />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-2.5 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className={dashboardSectionCardClass}>
            <CardHeader className={dashboardSectionCardHeaderClass}>
              <Skeleton className="h-5 w-32" />
            </CardHeader>
            <CardContent className={dashboardSectionChartContentClass}>
              <Skeleton
                className="w-full rounded-lg"
                style={{ height: dashboardChartHeight }}
              />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
        <CardTableSkeleton columnCount={4} rowCount={6} />
        <CardTableSkeleton columnCount={4} rowCount={6} />
        <CardTableSkeleton columnCount={4} rowCount={6} />
      </div>
    </div>
  );
}

export function ReportsRouteSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading reports">
      <DashboardPageHeaderSkeleton showAction />
      <Skeleton className="h-24 w-full rounded-lg" />
      <div className={dashboardTabsListClass}>
        <Skeleton className="h-9 w-16" />
        <Skeleton className="h-9 w-20" />
        <Skeleton className="h-9 w-20" />
        <Skeleton className="h-9 w-24" />
      </div>
      <div className={reportSalesMetricGridClass} aria-hidden>
        <Card className={cn(dashboardKpiCardClass, "[grid-area:rev]")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <Skeleton className="h-4 w-28 max-w-[70%]" />
            <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <Skeleton className="h-8 w-32" />
          </CardContent>
        </Card>
        <Card className={cn(dashboardKpiCardClass, "[grid-area:orders]")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <Skeleton className="h-4 w-28 max-w-[70%]" />
            <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <Skeleton className="h-8 w-32" />
          </CardContent>
        </Card>
        <Card className={cn(dashboardKpiCardClass, "[grid-area:aov]")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <Skeleton className="h-4 w-28 max-w-[70%]" />
            <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <Skeleton className="h-8 w-32" />
          </CardContent>
        </Card>
        <Card
          className={cn(
            dashboardKpiCardClass,
            "min-h-[12rem] h-full justify-between overflow-hidden [grid-area:drawer]",
          )}
        >
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <Skeleton className="h-4 w-40" />
          </CardHeader>
          <CardContent
            className={cn(
              dashboardKpiCardContentClass,
              "flex min-h-0 flex-1 flex-col",
            )}
          >
            <Skeleton className="h-6 w-32" />
            <Skeleton className="mt-1 h-3 w-56 max-w-full" />
            <div className="mt-auto flex min-h-0 flex-1 items-center gap-2 pt-1">
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-28" />
              </div>
              <Skeleton className="h-[7rem] w-[7rem] shrink-0 rounded-full sm:h-[8rem] sm:w-[8rem]" />
            </div>
          </CardContent>
        </Card>
      </div>
      <ReportPageSkeleton
        summaryCards={0}
        chartCards={2}
        tables={[{ columns: 3, rows: 8 }]}
      />
    </div>
  );
}

export function SettingsPageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading settings">
      <DashboardPageHeaderSkeleton />
      <div className={dashboardTabsListClass}>
        <Skeleton className="h-9 w-20" />
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-28" />
      </div>
      <Card
        className={cn(
          dashboardSectionCardClass,
          dashboardSettingsTabContentClass,
        )}
      >
        <CardHeader className={dashboardSectionCardHeaderClass}>
          <Skeleton className="h-5 w-40" />
        </CardHeader>
        <CardContent className="space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function ReportPageSkeleton({
  summaryCards = 4,
  summaryGridClassName = "grid-cols-2 lg:grid-cols-4",
  chartCards = 2,
  tables = [{ columns: 5, rows: 8 }],
}: {
  summaryCards?: number;
  summaryGridClassName?: string;
  chartCards?: number;
  tables?: Array<{ columns: number; rows?: number }>;
}) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading report">
      {summaryCards > 0 ? (
        <div className={cn("grid gap-4", summaryGridClassName)}>
          {Array.from({ length: summaryCards }).map((_, i) => (
            <Card key={i} className={dashboardKpiCardClass}>
              <CardHeader className={dashboardKpiCardHeaderClass}>
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
              </CardHeader>
              <CardContent className={dashboardKpiCardContentClass}>
                <Skeleton className="h-8 w-36" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: chartCards }).map((_, i) => (
          <Card key={i} className={dashboardSectionCardClass}>
            <CardHeader className={dashboardSectionCardHeaderClass}>
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
            </CardHeader>
            <CardContent className={dashboardSectionChartContentClass}>
              <Skeleton
                className="w-full rounded-lg"
                style={{ height: REPORT_CHART_HEIGHT }}
              />
            </CardContent>
          </Card>
        ))}
      </div>
      {tables.map((t, i) => (
        <Card key={i} className={dashboardSectionCardClass}>
          <CardHeader className={dashboardSectionCardHeaderPadding}>
            <Skeleton className="h-5 w-52" />
          </CardHeader>
          <CardContent className={dashboardSectionTableContentClass}>
            <DataTableSkeleton columnCount={t.columns} rowCount={t.rows ?? 8} />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function SnapshotsListSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading snapshots">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-4 w-full max-w-lg" />
        </div>
        <Skeleton className="h-10 w-full sm:w-48" />
      </div>
      <CardTableSkeleton
        columnCount={7}
        rowCount={8}
        columnLabels={[
          "Name",
          "Type",
          "Captured",
          "Taken by",
          "Period / scope",
          "Stock on Hand",
          "Actions",
        ]}
      />
    </div>
  );
}

export function SnapshotDetailSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading snapshot">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-4 w-full max-w-md" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-28" />
          <Skeleton className="h-10 w-28" />
        </div>
      </div>
      <ReportPageSkeleton
        summaryCards={10}
        summaryGridClassName="grid-cols-2 sm:grid-cols-5"
        chartCards={0}
        tables={[{ columns: 5, rows: 6 }]}
      />
    </div>
  );
}

export function SnapshotCompareSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading comparison">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>
        <Skeleton className="h-10 w-24" />
      </div>
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardSectionCardHeaderPadding}>
          <Skeleton className="h-5 w-36" />
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
      <CardTableSkeleton columnCount={4} rowCount={10} />
    </div>
  );
}

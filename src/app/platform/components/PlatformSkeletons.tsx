import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCardsSkeleton } from "@/components/ui/table-skeletons";
import {
  dashboardKpiCardClass,
  dashboardKpiCardContentClass,
  dashboardKpiCardHeaderClass,
  dashboardSectionCardClass,
  dashboardSectionCardHeaderPadding,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";

export function PlatformOverviewSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading overview">
      <StatCardsSkeleton count={5} />
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardSectionCardHeaderPadding}>
          <CardTitle className="text-sm font-semibold">
            Recent registrations
          </CardTitle>
        </CardHeader>
        <CardContent className={cn(dashboardSectionTableContentClass, "space-y-3 px-4 sm:px-6")}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between border-b py-3 last:border-0"
            >
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-56 max-w-[50%]" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function PlatformSettingsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading settings">
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardSectionCardHeaderPadding}>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full max-w-lg mt-2" />
        </CardHeader>
        <CardContent className="space-y-4 px-4 pb-6 sm:px-6">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-10 w-full max-w-md" />
            </div>
          ))}
        </CardContent>
      </Card>
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardSectionCardHeaderPadding}>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-full max-w-xl mt-2" />
        </CardHeader>
        <CardContent className="grid gap-4 px-4 pb-6 sm:grid-cols-2 sm:px-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function PlatformListSkeleton({
  rows = 8,
  title = "Loading",
}: {
  rows?: number;
  title?: string;
}) {
  return (
    <Card className={dashboardSectionCardClass} aria-busy="true" aria-label={title}>
      <CardHeader className={dashboardSectionCardHeaderPadding}>
        <CardTitle className="text-sm font-semibold">{title}</CardTitle>
      </CardHeader>
      <CardContent className={cn(dashboardSectionTableContentClass, "space-y-3 px-4 sm:px-6")}>
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="flex flex-wrap items-center justify-between gap-2 border-b py-3 last:border-0"
          >
            <div className="space-y-2 min-w-0 flex-1">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
            <Skeleton className="h-8 w-20 shrink-0 rounded-md" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function PlatformStatCard({
  label,
  value,
  loading,
}: {
  label: string;
  value: number | string;
  loading?: boolean;
}) {
  return (
    <Card className={dashboardKpiCardClass}>
      <CardHeader className={dashboardKpiCardHeaderClass}>
        <CardTitle className="text-[0.625rem] font-medium text-muted-foreground sm:text-[0.6875rem]">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent className={dashboardKpiCardContentClass}>
        {loading ? (
          <Skeleton className="h-8 w-16" />
        ) : (
          <p className="text-base font-bold tabular-nums sm:text-lg">{value}</p>
        )}
      </CardContent>
    </Card>
  );
}

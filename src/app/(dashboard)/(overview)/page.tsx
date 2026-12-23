import { Suspense } from "react";
import { DashboardPaginatedTables } from "../components/DashboardPaginatedTables";
import {
  DashboardChartsSection,
  DashboardKpiSection,
} from "../components/DashboardHomeSections";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import {
  dashboardPageSpacingClass,
  dashboardPageTitleClass,
  dashboardPageSubtitleClass,
  dashboardSectionCardClass,
  dashboardSectionCardHeaderClass,
  dashboardSectionChartContentClass,
  dashboardChartHeight,
} from "@/lib/dashboard-card";
import { getDefaultTenantRoute } from "@/lib/tenant-navigation";
import {
  branchScopeToActiveId,
  resolveServerBranchScope,
} from "@/lib/branch-server";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardDrawerStatsSkeleton } from "@/components/ui/table-skeletons";

function DashboardChartsSkeleton() {
  return (
    <div
      className="grid min-w-0 grid-cols-1 gap-2.5 md:grid-cols-3"
      aria-busy="true"
      aria-label="Loading charts"
    >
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
  );
}

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session || !session.user.organizationId) {
    redirect("/login");
  }

  if (!hasPermission(session.user.permissions, Permission.VIEW_DASHBOARD)) {
    redirect(getDefaultTenantRoute(session.user.permissions));
  }

  const organizationId = session.user.organizationId;
  const branchScope = await resolveServerBranchScope(session);
  const branchId = branchScope.mode === "branch" ? branchScope.branchId : null;
  const canSeeProfit = hasPermission(
    session.user.permissions,
    Permission.VIEW_PRODUCT_COST
  );

  return (
    <div className={dashboardPageSpacingClass}>
      <div>
        <h1 className={dashboardPageTitleClass}>Dashboard - Today</h1>
        <p className={dashboardPageSubtitleClass}>
          Overview of today&apos;s sales and performance
        </p>
      </div>

      <Suspense
        fallback={<DashboardDrawerStatsSkeleton hasProfit={canSeeProfit} />}
      >
        <DashboardKpiSection
          organizationId={organizationId}
          branchId={branchId}
          permissions={session.user.permissions}
        />
      </Suspense>

      <Suspense fallback={<DashboardChartsSkeleton />}>
        <DashboardChartsSection
          organizationId={organizationId}
          branchId={branchId}
        />
      </Suspense>

      <DashboardPaginatedTables
        branchScope={branchScope}
        initialActiveBranchId={branchScopeToActiveId(branchScope)}
      />
    </div>
  );
}

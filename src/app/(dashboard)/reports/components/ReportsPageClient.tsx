"use client";

import { useState } from "react";
import { useBranchScope } from "@/hooks/useBranchScope";
import type { BranchScope } from "@/lib/branch-scope";
import { ReportBranchFilter } from "./ReportBranchFilter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CollapsibleFilterPanel } from "@/components/dashboard/CollapsibleFilterPanel";
import { DateRangeFilter } from "./DateRangeFilter";
import { SalesReport } from "./SalesReport";
import { InventoryReport } from "./InventoryReport";
import { EmployeeReport } from "./EmployeeReport";
import { FinancialReport } from "./FinancialReport";
import { Button } from "@/components/ui/button";
import { Camera, Download, Loader2 } from "lucide-react";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { TakeSnapshotDialog } from "@/app/(dashboard)/snapshots/components/TakeSnapshotDialog";
import {
  dashboardPageHeaderClass,
  dashboardPageHeaderActionsClass,
  dashboardTabsListClass,
  dashboardTabsTriggerClass,
} from "@/lib/dashboard-card";

type ReportType = "sales" | "inventory" | "employees" | "financial";

function localYmdToday() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function ReportsPageClient({
  initialSalesReport,
  initialStartDate,
  initialEndDate,
  branchScope,
  initialReportBranchId = "",
}: {
  initialSalesReport?: unknown | null;
  initialStartDate?: string;
  initialEndDate?: string;
  branchScope?: BranchScope;
  initialReportBranchId?: string;
} = {}) {
  const { data: session } = useSession();
  const [activeTab, setActiveTab] = useState<ReportType>("sales");
  const [startDate, setStartDate] = useState(
    initialStartDate ?? localYmdToday()
  );
  const [endDate, setEndDate] = useState(initialEndDate ?? localYmdToday());
  const scope = useBranchScope({
    branchScope: branchScope ?? {
      mode: "branch",
      branchId: initialReportBranchId,
    },
    activeBranchId: initialReportBranchId,
  });
  const reportBranchId = scope.activeBranchId;
  const setReportBranchId = scope.setActiveBranchId;
  const [loading, setLoading] = useState(false);

  const canExport = session?.user?.permissions &&
    hasPermission(session.user.permissions, Permission.EXPORT_REPORTS);

  const canCreateSnapshot =
    session?.user?.permissions &&
    (hasPermission(session.user.permissions, Permission.FULL_ACCESS) ||
      hasPermission(
        session.user.permissions,
        Permission.CREATE_INVENTORY_SNAPSHOT
      ));

  const handleExport = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        type: activeTab,
      });
      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);
      if (reportBranchId) params.append("branchId", reportBranchId);

      const response = await fetch(`/api/reports/export?${params.toString()}`);
      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${activeTab}-report-${new Date().toISOString().split("T")[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } else {
        alert("Failed to export report");
      }
    } catch (error) {
      console.error("Error exporting report:", error);
      alert("Failed to export report");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className={dashboardPageHeaderClass}>
        <div className="min-w-0">
          <h1 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
            Reports
          </h1>
          <p className="text-muted-foreground">
            View and analyze your business reports
          </p>
        </div>
        {(canExport || canCreateSnapshot) && (
          <div className={dashboardPageHeaderActionsClass}>
          {canCreateSnapshot && (
            <TakeSnapshotDialog
              kind="combined"
              startDate={startDate}
              endDate={endDate}
              branchId={reportBranchId || undefined}
            >
              <Button variant="brandOutline" className="w-full sm:w-auto">
                <Camera className="mr-2 h-4 w-4" />
                Take business snapshot
              </Button>
            </TakeSnapshotDialog>
          )}
          {canExport && (
          <Button
            onClick={handleExport}
            disabled={loading}
            variant="brandOutline"
            className="w-full sm:w-auto"
          >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Exporting...
            </>
          ) : (
            <>
              <Download className="mr-2 h-4 w-4" />
              Export
            </>
          )}
          </Button>
          )}
          </div>
        )}
      </div>

      <CollapsibleFilterPanel
        defaultOpen
        activeCount={
          (startDate ? 1 : 0) +
          (endDate ? 1 : 0) +
          (reportBranchId && reportBranchId !== "all" ? 1 : 0)
        }
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-end">
          <DateRangeFilter
            startDate={startDate}
            endDate={endDate}
            onStartDateChange={setStartDate}
            onEndDateChange={setEndDate}
            onClear={() => {
              setStartDate("");
              setEndDate("");
            }}
          />
          {scope.resolved && reportBranchId ? (
            <ReportBranchFilter
              value={reportBranchId}
              onChange={setReportBranchId}
            />
          ) : null}
        </div>
      </CollapsibleFilterPanel>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ReportType)}>
        <TabsList className={dashboardTabsListClass}>
          <TabsTrigger value="sales" className={dashboardTabsTriggerClass}>Sales</TabsTrigger>
          <TabsTrigger value="financial" className={dashboardTabsTriggerClass}>Financial</TabsTrigger>
          <TabsTrigger value="inventory" className={dashboardTabsTriggerClass}>Inventory</TabsTrigger>
          <TabsTrigger value="employees" className={dashboardTabsTriggerClass}>Employees</TabsTrigger>
        </TabsList>

        <TabsContent value="sales" className="mt-6">
          <SalesReport
            startDate={startDate}
            endDate={endDate}
            branchId={reportBranchId}
            initialData={initialSalesReport}
          />
        </TabsContent>

        <TabsContent value="financial" className="mt-6">
          <FinancialReport
            startDate={startDate}
            endDate={endDate}
            branchId={reportBranchId}
          />
        </TabsContent>

        <TabsContent value="inventory" className="mt-6">
          <InventoryReport
            startDate={startDate}
            endDate={endDate}
            branchId={reportBranchId}
          />
        </TabsContent>

        <TabsContent value="employees" className="mt-6">
          <EmployeeReport
            startDate={startDate}
            endDate={endDate}
            branchId={reportBranchId}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}


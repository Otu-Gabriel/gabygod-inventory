import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ReportsPageClient } from "./components/ReportsPageClient";
import { fetchWithSessionCookies } from "@/lib/rsc-session-fetch";
import {
  branchScopeToActiveId,
  resolveServerBranchScope,
} from "@/lib/branch-server";

function localYmdToday() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default async function ReportsPage() {
  const session = await getServerSession(authOptions);

  if (
    !session ||
    !hasPermission(session.user.permissions, Permission.VIEW_REPORTS)
  ) {
    redirect("/");
  }

  const branchScope = await resolveServerBranchScope(session);
  const activeBranchId = branchScopeToActiveId(branchScope);

  const today = localYmdToday();
  const reportParams = new URLSearchParams({
    type: "sales",
    startDate: today,
    endDate: today,
  });
  if (activeBranchId) reportParams.set("branchId", activeBranchId);

  const initialSalesReport = await fetchWithSessionCookies(
    `/api/reports?${reportParams.toString()}`
  );

  return (
    <ReportsPageClient
      initialSalesReport={initialSalesReport}
      initialStartDate={today}
      initialEndDate={today}
      branchScope={branchScope}
      initialReportBranchId={activeBranchId}
    />
  );
}

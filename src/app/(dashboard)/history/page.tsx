import { HistoryPageClient } from "./components/HistoryPageClient";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import {
  branchScopeToActiveId,
  resolveServerBranchScope,
} from "@/lib/branch-server";

export default async function HistoryPage() {
  const session = await getServerSession(authOptions);

  if (
    !session ||
    !hasPermission(session.user.permissions, Permission.VIEW_AUDIT_LOGS)
  ) {
    redirect("/");
  }

  const branchScope = await resolveServerBranchScope(session);

  return (
    <HistoryPageClient
      branchScope={branchScope}
      initialActiveBranchId={branchScopeToActiveId(branchScope)}
    />
  );
}


import { SalesPageClient } from "./components/SalesPageClient";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import {
  branchScopeToActiveId,
  resolveServerBranchScope,
} from "@/lib/branch-server";

export default async function SalesPage() {
  const session = await getServerSession(authOptions);

  if (
    !session ||
    !hasPermission(session.user.permissions, Permission.VIEW_SALES)
  ) {
    redirect("/");
  }

  const canCreate = hasPermission(
    session.user.permissions,
    Permission.CREATE_SALES
  );

  const branchScope = await resolveServerBranchScope(session);

  return (
    <div className="space-y-4">
      <SalesPageClient
        canCreate={canCreate}
        branchScope={branchScope}
        initialActiveBranchId={branchScopeToActiveId(branchScope)}
      />
    </div>
  );
}
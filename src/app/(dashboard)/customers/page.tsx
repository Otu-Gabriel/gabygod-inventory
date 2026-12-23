import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { CustomersPageClient } from "./components/CustomersPageClient";
import {
  branchScopeToActiveId,
  resolveServerBranchScope,
} from "@/lib/branch-server";

export default async function CustomersPage() {
  const session = await getServerSession(authOptions);

  if (
    !session ||
    !hasPermission(session.user.permissions, Permission.VIEW_CUSTOMERS)
  ) {
    redirect("/");
  }

  const branchScope = await resolveServerBranchScope(session);

  return (
    <CustomersPageClient
      branchScope={branchScope}
      initialActiveBranchId={branchScopeToActiveId(branchScope)}
    />
  );
}
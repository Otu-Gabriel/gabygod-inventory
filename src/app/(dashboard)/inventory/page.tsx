import { InventoryTableWithAddButton } from "./components/InventoryTableWithAdd";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import {
  branchScopeToActiveId,
  resolveServerBranchScope,
} from "@/lib/branch-server";

export default async function InventoryPage() {
  const session = await getServerSession(authOptions);

  if (
    !session ||
    !hasPermission(session.user.permissions, Permission.VIEW_INVENTORY)
  ) {
    redirect("/");
  }

  const canCreate = hasPermission(
    session.user.permissions,
    Permission.CREATE_INVENTORY
  );
  const canViewProductCost = hasPermission(
    session.user.permissions,
    Permission.VIEW_PRODUCT_COST
  );
  const canEditProductCost = hasPermission(
    session.user.permissions,
    Permission.EDIT_PRODUCT_COST
  );
  const canEditInventory = hasPermission(
    session.user.permissions,
    Permission.EDIT_INVENTORY
  );

  const branchScope = await resolveServerBranchScope(session);

  return (
    <InventoryTableWithAddButton
      canCreate={canCreate}
      canEditInventory={canEditInventory}
      canViewProductCost={canViewProductCost}
      canEditProductCost={canEditProductCost}
      branchScope={branchScope}
      initialActiveBranchId={branchScopeToActiveId(branchScope)}
    />
  );
}
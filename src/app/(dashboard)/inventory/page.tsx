import { InventoryTableWithAddButton } from "./components/InventoryTableWithAdd";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { DEFAULT_PAGE_SIZE } from "@/lib/api-pagination";
import { fetchWithSessionCookies } from "@/lib/rsc-session-fetch";
import {
  branchScopeToActiveId,
  resolveServerBranchScope,
} from "@/lib/branch-server";

type InventoryListPayload = {
  products: unknown[];
  pagination?: {
    total?: number;
    totalPages?: number;
  };
};

type CategoriesPayload = {
  categories?: Array<{ name: string }>;
};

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

  const [productsPayload, categoriesPayload] = await Promise.all([
    fetchWithSessionCookies<InventoryListPayload>(
      `/api/inventory?page=1&limit=${DEFAULT_PAGE_SIZE}`
    ),
    fetchWithSessionCookies<CategoriesPayload>("/api/categories?limit=1000"),
  ]);

  const initialData = productsPayload
    ? {
        ...productsPayload,
        categories: (categoriesPayload?.categories || []).map(
          (item) => item.name
        ),
      }
    : null;

  return (
    <InventoryTableWithAddButton
      canCreate={canCreate}
      canEditInventory={canEditInventory}
      canViewProductCost={canViewProductCost}
      canEditProductCost={canEditProductCost}
      initialData={initialData}
      branchScope={branchScope}
      initialActiveBranchId={branchScopeToActiveId(branchScope)}
    />
  );
}

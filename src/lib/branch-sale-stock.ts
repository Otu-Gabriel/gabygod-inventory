import { prisma } from "./prisma";
import { ensureOrganizationBranches, syncProductStockFromBranches } from "./branch-bootstrap";
import {
  decrementBranchStock,
  incrementBranchStock,
} from "./branch-inventory";

export async function resolveSaleBranchId(
  organizationId: string,
  saleBranchId: string | null | undefined
): Promise<string> {
  if (saleBranchId) return saleBranchId;
  const branch = await ensureOrganizationBranches(organizationId);
  return branch.id;
}

export async function getBranchStockLevel(
  branchId: string,
  productId: string
): Promise<number> {
  const row = await prisma.branchProduct.findUnique({
    where: { branchId_productId: { branchId, productId } },
    select: { stock: true },
  });
  return row?.stock ?? 0;
}

export function quantityByProductId(
  items: Array<{ productId: string; quantity: number; baseQuantity?: number | null }>
): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of items) {
    const qty = item.baseQuantity ?? item.quantity;
    map.set(item.productId, (map.get(item.productId) ?? 0) + qty);
  }
  return map;
}

export async function restoreItemsToBranchStock(
  branchId: string,
  items: Array<{ productId: string; quantity: number; baseQuantity?: number | null }>
) {
  const touched = new Set<string>();
  for (const item of items) {
    const qty = item.baseQuantity ?? item.quantity;
    if (qty <= 0) continue;
    await incrementBranchStock(branchId, item.productId, qty);
    touched.add(item.productId);
  }
  return touched;
}

export async function deductItemsFromBranchStock(
  branchId: string,
  items: Array<{ productId: string; quantity: number; baseQuantity?: number | null }>
): Promise<{ ok: true } | { ok: false; productName: string; available: number; required: number }> {
  for (const item of items) {
    const qty = item.baseQuantity ?? item.quantity;
    if (qty <= 0) continue;
    const product = await prisma.product.findUnique({
      where: { id: item.productId },
      select: { name: true },
    });
    const ok = await decrementBranchStock(branchId, item.productId, qty);
    if (!ok) {
      const available = await getBranchStockLevel(branchId, item.productId);
      return {
        ok: false,
        productName: product?.name ?? "Product",
        available,
        required: qty,
      };
    }
  }
  return { ok: true };
}

export async function assertItemsAvailableOnBranch(
  branchId: string,
  items: Array<{ productId: string; quantity: number; baseQuantity?: number | null }>,
  creditByProduct: Map<string, number>
): Promise<{ ok: true } | { ok: false; message: string }> {
  for (const item of items) {
    const required = item.baseQuantity ?? item.quantity;
    if (required <= 0) continue;
    const onHand = await getBranchStockLevel(branchId, item.productId);
    const credit = creditByProduct.get(item.productId) ?? 0;
    const available = onHand + credit;
    if (available < required) {
      const product = await prisma.product.findUnique({
        where: { id: item.productId },
        select: { name: true },
      });
      return {
        ok: false,
        message: `Insufficient stock for ${product?.name ?? "product"}. Available: ${available}, Required: ${required}`,
      };
    }
  }
  return { ok: true };
}

export async function syncCatalogStockForProducts(productIds: Iterable<string>) {
  for (const id of Array.from(new Set(productIds))) {
    await syncProductStockFromBranches(id);
  }
}
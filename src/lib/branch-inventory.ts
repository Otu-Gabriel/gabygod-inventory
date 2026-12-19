import { prisma } from "./prisma";
import {
  applyBranchProductToCatalog,
  type CatalogProduct,
} from "./branch-product";

export async function mergeProductsWithBranch<
  T extends CatalogProduct,
>(branchId: string, products: T[]): Promise<T[]> {
  if (products.length === 0) return products;
  const rows = await prisma.branchProduct.findMany({
    where: {
      branchId,
      productId: { in: products.map((p) => p.id) },
    },
    select: {
      productId: true,
      stock: true,
      minStock: true,
      price: true,
      variations: true,
    },
  });
  const byProduct = new Map(rows.map((r) => [r.productId, r]));
  return products.map((product) =>
    applyBranchProductToCatalog(product, byProduct.get(product.id) ?? null)
  );
}

export async function getBranchMergedProduct(
  branchId: string,
  product: CatalogProduct
) {
  const row = await prisma.branchProduct.findUnique({
    where: {
      branchId_productId: { branchId, productId: product.id },
    },
    select: {
      stock: true,
      minStock: true,
      price: true,
      variations: true,
    },
  });
  return applyBranchProductToCatalog(product, row);
}

export async function decrementBranchStock(
  branchId: string,
  productId: string,
  baseQuantity: number
) {
  const row = await prisma.branchProduct.findUnique({
    where: { branchId_productId: { branchId, productId } },
  });
  if (!row || row.stock < baseQuantity) {
    return false;
  }
  await prisma.branchProduct.update({
    where: { branchId_productId: { branchId, productId } },
    data: { stock: { decrement: baseQuantity } },
  });
  await import("./branch-bootstrap").then(({ syncProductStockFromBranches }) =>
    syncProductStockFromBranches(productId)
  );
  return true;
}

export async function incrementBranchStock(
  branchId: string,
  productId: string,
  baseQuantity: number
) {
  await prisma.branchProduct.upsert({
    where: { branchId_productId: { branchId, productId } },
    create: { branchId, productId, stock: baseQuantity, minStock: 0 },
    update: { stock: { increment: baseQuantity } },
  });
  await import("./branch-bootstrap").then(({ syncProductStockFromBranches }) =>
    syncProductStockFromBranches(productId)
  );
}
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
      isVisible: true,
    },
    select: {
      productId: true,
      stock: true,
      minStock: true,
      price: true,
      variations: true,
      isVisible: true,
    },
  });
  const byProduct = new Map(rows.map((r) => [r.productId, r]));
  return products
    .filter((product) => byProduct.has(product.id))
    .map((product) =>
      applyBranchProductToCatalog(product, byProduct.get(product.id) ?? null)
    );
}

function effectiveConsolidatedPrice(
  product: CatalogProduct,
  rows: Array<{ price: number | null }>
): number {
  if (rows.length === 0) return Number(product.price);
  const effective = rows.map((r) =>
    r.price != null ? Number(r.price) : Number(product.price)
  );
  const unique = new Set(effective);
  if (unique.size === 1) return Array.from(unique)[0]!;
  return Number(product.price);
}

export async function mergeProductsConsolidated<
  T extends CatalogProduct,
>(organizationId: string, products: T[]): Promise<T[]> {
  if (products.length === 0) return products;
  const rows = await prisma.branchProduct.findMany({
    where: {
      productId: { in: products.map((p) => p.id) },
      isVisible: true,
      branch: { organizationId, isActive: true },
    },
    select: {
      productId: true,
      stock: true,
      minStock: true,
      price: true,
    },
  });
  const byProduct = new Map<string, typeof rows>();
  for (const row of rows) {
    const list = byProduct.get(row.productId) ?? [];
    list.push(row);
    byProduct.set(row.productId, list);
  }
  return products.flatMap((product) => {
    const branchRows = byProduct.get(product.id) ?? [];
    if (branchRows.length === 0) {
      return [];
    }
    const stock = branchRows.reduce((sum, r) => sum + r.stock, 0);
    const minStock = Math.max(
      ...branchRows.map((r) => r.minStock),
      product.minStock ?? 0
    );
    const price = effectiveConsolidatedPrice(product, branchRows);
    return [
      applyBranchProductToCatalog(product, {
        stock,
        minStock,
        price,
        variations: null,
      }),
    ];
  });
}

export async function getConsolidatedMergedProduct(
  organizationId: string,
  product: CatalogProduct
) {
  const rows = await prisma.branchProduct.findMany({
    where: {
      productId: product.id,
      isVisible: true,
      branch: { organizationId, isActive: true },
    },
    select: { stock: true, minStock: true, price: true },
  });
  if (rows.length === 0) {
    return applyBranchProductToCatalog(product, null);
  }
  const stock = rows.reduce((sum, r) => sum + r.stock, 0);
  const minStock = Math.max(
    ...rows.map((r) => r.minStock),
    product.minStock ?? 0
  );
  const price = effectiveConsolidatedPrice(product, rows);
  return applyBranchProductToCatalog(product, {
    stock,
    minStock,
    price,
    variations: null,
  });
}

export async function applyInventoryBranchMerge<
  T extends CatalogProduct,
>(
  scope: { mode: "all" } | { mode: "branch"; branchId: string },
  organizationId: string,
  products: T[]
): Promise<T[]> {
  if (scope.mode === "all") {
    return mergeProductsConsolidated(organizationId, products);
  }
  return mergeProductsWithBranch(scope.branchId, products);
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
import type { Prisma } from "@prisma/client";

export type CatalogProduct = {
  id: string;
  name: string;
  sku: string;
  price: number;
  stock: number;
  minStock?: number;
  variations?: unknown;
  category?: string;
  baseUnit?: string;
  cost?: number | null;
  [key: string]: unknown;
};

export type BranchProductRow = {
  stock: number;
  minStock: number;
  price: number | null;
  variations: unknown;
  isVisible?: boolean;
};

export function applyBranchProductToCatalog<
  T extends CatalogProduct,
>(product: T, branchRow?: BranchProductRow | null): T {
  if (!branchRow) {
    return {
      ...product,
      stock: 0,
      minStock: product.minStock ?? 0,
    };
  }
  const price =
    branchRow.price != null ? Number(branchRow.price) : Number(product.price);
  let variations =
    branchRow.variations != null ? branchRow.variations : product.variations;
  if (
    branchRow.variations == null &&
    branchRow.price != null &&
    Array.isArray(product.variations)
  ) {
    const primaryIndex = product.variations.reduce(
      (selectedIndex, variation, index, all) => {
        const quantity = Number(
          (variation as { quantityInBaseUnit?: unknown })?.quantityInBaseUnit
        );
        const selectedQuantity = Number(
          (all[selectedIndex] as { quantityInBaseUnit?: unknown })
            ?.quantityInBaseUnit
        );
        return Number.isFinite(quantity) &&
          quantity > 0 &&
          (!Number.isFinite(selectedQuantity) || quantity < selectedQuantity)
          ? index
          : selectedIndex;
      },
      -1
    );
    if (primaryIndex >= 0) {
      variations = product.variations.map((variation, index) =>
        index === primaryIndex
          ? { ...(variation as Record<string, unknown>), price }
          : variation
      );
    }
  }
  return {
    ...product,
    stock: branchRow.stock,
    minStock: branchRow.minStock ?? product.minStock ?? 0,
    price,
    variations,
  };
}

export function branchProductSelect() {
  return {
    stock: true,
    minStock: true,
    price: true,
    variations: true,
    branchId: true,
    productId: true,
    isVisible: true,
  } satisfies Prisma.BranchProductSelect;
}
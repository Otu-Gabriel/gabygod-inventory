/**
 * Normalizes product variation JSON and resolves price/cost per sale unit.
 * Stock is always in base units; each variation defines quantityInBaseUnit and optional cost per sale unit.
 */

export type ProductVariationRow = {
  name: string;
  quantityInBaseUnit: number;
  price: number;
  cost: number | null;
};

export type ProductLike = {
  variations?: unknown;
  baseUnit?: string | null;
  price?: number | null;
  cost?: number | null;
};

export function normalizeSaleUnit(raw: unknown): string {
  const s = String(raw ?? "").trim();
  return s.length > 0 ? s : "item";
}

export function getProductVariations(product: ProductLike): ProductVariationRow[] {
  const raw = Array.isArray(product.variations) ? product.variations : [];
  const normalized = raw
    .map((v: any) => {
      const costRaw = v?.cost;
      let cost: number | null = null;
      if (costRaw !== undefined && costRaw !== null && costRaw !== "") {
        const c = Number(costRaw);
        if (Number.isFinite(c) && c >= 0) cost = c;
      }
      return {
        name: String(v?.name || "").trim(),
        quantityInBaseUnit: Number(v?.quantityInBaseUnit || 0),
        price: Number(v?.price || 0),
        cost,
      };
    })
    .filter((v) => v.name && v.quantityInBaseUnit > 0 && v.price >= 0);

  if (normalized.length > 0) return normalized;

  const fallbackCost =
    product.cost != null && product.cost !== undefined && Number.isFinite(Number(product.cost))
      ? Math.max(0, Number(product.cost))
      : null;

  return [
    {
      name: String(product.baseUnit || "item"),
      quantityInBaseUnit: 1,
      price: Number(product.price || 0),
      cost: fallbackCost,
    },
  ];
}

export function getVariation(product: ProductLike, saleUnit: string): ProductVariationRow {
  const variations = getProductVariations(product);
  const unit = normalizeSaleUnit(saleUnit);
  const minQty = Math.min(...variations.map((v) => v.quantityInBaseUnit));
  return (
    variations.find((v) => v.name.toLowerCase() === unit.toLowerCase()) ||
    variations.find((v) => v.quantityInBaseUnit === minQty) ||
    variations[0]
  );
}

export function getProductUnitPrice(product: ProductLike, saleUnit: string): number {
  return Number(getVariation(product, saleUnit)?.price || 0);
}

/** Cost for one sale unit of the resolved variation; falls back to product.cost. */
export function getProductUnitCost(product: ProductLike, saleUnit: string): number {
  const v = getVariation(product, saleUnit);
  if (v.cost !== null && v.cost !== undefined && Number.isFinite(v.cost)) {
    return Math.max(0, v.cost);
  }
  const fallback =
    product.cost != null && product.cost !== undefined && Number.isFinite(Number(product.cost))
      ? Number(product.cost)
      : 0;
  return Math.max(0, fallback);
}

export function getBaseQuantity(product: ProductLike, quantity: number, saleUnit: string): number {
  const variation = getVariation(product, saleUnit);
  return Math.max(1, Number(variation?.quantityInBaseUnit || 1)) * quantity;
}

export function computeLineCOGS(
  product: ProductLike,
  quantity: number,
  saleUnit: string
): { unitCost: number; lineCOGS: number } {
  const unit = normalizeSaleUnit(saleUnit);
  const unitCost = getProductUnitCost(product, unit);
  return { unitCost, lineCOGS: unitCost * quantity };
}

/** COGS for reporting: prefer snapshot on SaleItem; else legacy product.cost × quantity. */
export function saleItemLineCogs(item: {
  lineCOGS?: number | null;
  quantity: number;
  product?: { cost?: number | null } | null;
}): number {
  if (item.lineCOGS != null && item.lineCOGS !== undefined && Number.isFinite(Number(item.lineCOGS))) {
    return Number(item.lineCOGS);
  }
  const c = item.product?.cost ?? 0;
  return Number(c) * item.quantity;
}

export function normalizeVariationsForStorage(input: unknown): ProductVariationRow[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((v: any) => {
      const name = String(v?.name || "").trim();
      const quantityInBaseUnit = Number(v?.quantityInBaseUnit || 0);
      const price = Number(v?.price || 0);
      let cost: number | null = null;
      const costRaw = v?.cost;
      if (costRaw !== undefined && costRaw !== null && costRaw !== "") {
        const c = Number(costRaw);
        if (Number.isFinite(c) && c >= 0) cost = c;
      }
      return { name, quantityInBaseUnit, price, cost };
    })
    .filter((v) => v.name && v.quantityInBaseUnit > 0 && v.price >= 0);
}

/** Name of the variation with the smallest quantityInBaseUnit (the stock base unit). */
export function deriveBaseUnitFromVariations(
  variations: Array<{ name: string; quantityInBaseUnit: number }>
): string {
  if (!variations.length) return "item";
  let smallest = variations[0];
  for (const variation of variations) {
    if (variation.quantityInBaseUnit < smallest.quantityInBaseUnit) {
      smallest = variation;
    }
  }
  return smallest.name.trim() || "item";
}

/** List price from the smallest-unit variation. */
export function derivePrimaryPriceFromVariations(
  variations: Array<{ quantityInBaseUnit: number; price: number }>
): number {
  if (!variations.length) return 0;
  const minQty = Math.min(...variations.map((v) => v.quantityInBaseUnit));
  const match = variations.find((v) => v.quantityInBaseUnit === minQty);
  return match?.price ?? variations[0].price;
}

/** Unit cost per base stock unit (smallest variation), with product-level fallback. */
export function derivePrimaryCostFromVariations(
  variations: Array<{ quantityInBaseUnit: number; cost?: number | null }>,
  fallbackCost?: number | null
): number {
  if (!variations.length) {
    return fallbackCost != null && Number.isFinite(Number(fallbackCost))
      ? Math.max(0, Number(fallbackCost))
      : 0;
  }
  const minQty = Math.min(...variations.map((v) => v.quantityInBaseUnit));
  const match =
    variations.find((v) => v.quantityInBaseUnit === minQty) ?? variations[0];
  if (match.cost != null && Number.isFinite(match.cost)) {
    return Math.max(0, match.cost);
  }
  return fallbackCost != null && Number.isFinite(Number(fallbackCost))
    ? Math.max(0, Number(fallbackCost))
    : 0;
}

/** Inventory cost for one product: base-unit cost × stock on hand. */
export function productStockCostValue(product: ProductLike & { stock: number }): number {
  const variations = getProductVariations(product);
  const unitCost = derivePrimaryCostFromVariations(variations, product.cost);
  return unitCost * Math.max(0, product.stock);
}

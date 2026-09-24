import { Prisma } from "@prisma/client";

export type InventoryPricingFilter =
  | "missing_price"
  | "missing_cost"
  | "missing_both";

export function parseInventoryPricingFilter(
  raw: string | null | undefined,
  canViewCost: boolean
): InventoryPricingFilter | null {
  if (raw === "missing_price") return "missing_price";
  if (!canViewCost) return null;
  if (raw === "missing_cost" || raw === "missing_both") return raw;
  return null;
}

function isPositiveMoney(value: unknown): boolean {
  if (value == null || value === "") return false;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0;
}

function productVariations(product: { variations?: unknown }): unknown[] {
  return Array.isArray(product.variations) ? product.variations : [];
}

export function productHasUsablePrice(product: {
  price?: number | null;
  variations?: unknown;
}): boolean {
  if (isPositiveMoney(product.price)) return true;
  return productVariations(product).some((row) =>
    isPositiveMoney((row as { price?: unknown })?.price)
  );
}

export function productHasUsableCost(product: {
  cost?: number | null;
  variations?: unknown;
}): boolean {
  if (isPositiveMoney(product.cost)) return true;
  return productVariations(product).some((row) =>
    isPositiveMoney((row as { cost?: unknown })?.cost)
  );
}

export function productMatchesPricingFilter(
  product: {
    price?: number | null;
    cost?: number | null;
    variations?: unknown;
  },
  filter: InventoryPricingFilter
): boolean {
  if (filter === "missing_price") return !productHasUsablePrice(product);
  if (filter === "missing_cost") return !productHasUsableCost(product);
  return !productHasUsablePrice(product) && !productHasUsableCost(product);
}

/**
 * Cost and price live on Product columns and on each sale-unit in variations JSON.
 * A product has cost/price if either the product field or any variation is > 0.
 */
const noPriceSql = Prisma.sql`(
  COALESCE(p.price, 0) <= 0
  AND NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(
      CASE
        WHEN p.variations IS NULL THEN '[]'::jsonb
        WHEN jsonb_typeof(p.variations::jsonb) = 'array' THEN p.variations::jsonb
        ELSE '[]'::jsonb
      END
    ) AS v
    WHERE (v->>'price') ~ '^[0-9]+(\\.[0-9]+)?$'
      AND (v->>'price')::numeric > 0
  )
)`;

const noCostSql = Prisma.sql`(
  (p.cost IS NULL OR p.cost <= 0)
  AND NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(
      CASE
        WHEN p.variations IS NULL THEN '[]'::jsonb
        WHEN jsonb_typeof(p.variations::jsonb) = 'array' THEN p.variations::jsonb
        ELSE '[]'::jsonb
      END
    ) AS v
    WHERE (v->>'cost') ~ '^[0-9]+(\\.[0-9]+)?$'
      AND (v->>'cost')::numeric > 0
  )
)`;

export function inventoryPricingSql(
  filter: InventoryPricingFilter
): Prisma.Sql {
  if (filter === "missing_price") return noPriceSql;
  if (filter === "missing_cost") return noCostSql;
  return Prisma.sql`(${noPriceSql} AND ${noCostSql})`;
}

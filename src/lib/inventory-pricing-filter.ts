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

function noPriceWhere(): Prisma.ProductWhereInput {
  return { price: { lte: 0 } };
}

function noCostWhere(): Prisma.ProductWhereInput {
  return { OR: [{ cost: null }, { cost: { lte: 0 } }] };
}

export function inventoryPricingPrismaWhere(
  filter: InventoryPricingFilter
): Prisma.ProductWhereInput {
  if (filter === "missing_price") return noPriceWhere();
  if (filter === "missing_cost") return noCostWhere();
  return { AND: [noPriceWhere(), noCostWhere()] };
}

const noPriceSql = Prisma.sql`COALESCE(p.price, 0) <= 0`;
const noCostSql = Prisma.sql`(p.cost IS NULL OR p.cost <= 0)`;

export function inventoryPricingSql(
  filter: InventoryPricingFilter
): Prisma.Sql {
  if (filter === "missing_price") return noPriceSql;
  if (filter === "missing_cost") return noCostSql;
  return Prisma.sql`(${noPriceSql} AND ${noCostSql})`;
}

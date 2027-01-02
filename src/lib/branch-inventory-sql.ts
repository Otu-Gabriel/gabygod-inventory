import { Prisma } from "@prisma/client";

/** Per-branch stock row joined to Product. */
export function singleBranchProductJoinSql(branchId: string) {
  return Prisma.sql`
    INNER JOIN "BranchProduct" bp ON bp."productId" = p.id AND bp."branchId" = ${branchId} AND bp."isVisible" = true
  `;
}

/** Aggregated stock across active branches for an org. */
export function consolidatedBranchProductJoinSql(organizationId: string) {
  return Prisma.sql`
    INNER JOIN (
      SELECT bp."productId",
             SUM(bp.stock)::int AS stock,
             MAX(bp."minStock")::int AS "minStock",
             MIN(COALESCE(bp.price, p_i.price))::float AS branch_price_min,
             MAX(COALESCE(bp.price, p_i.price))::float AS branch_price_max
      FROM "BranchProduct" bp
      INNER JOIN "Branch" br ON br.id = bp."branchId"
      INNER JOIN "Product" p_i ON p_i.id = bp."productId"
      WHERE br."organizationId" = ${organizationId}
        AND br."isActive" = true
        AND bp."isVisible" = true
      GROUP BY bp."productId"
    ) bp ON bp."productId" = p.id
  `;
}

export function branchProductPriceSelectSql(consolidated: boolean) {
  if (consolidated) {
    return Prisma.sql`
      CASE
        WHEN bp.branch_price_min = bp.branch_price_max THEN bp.branch_price_min
        ELSE p.price
      END
    `;
  }
  return Prisma.sql`COALESCE(bp.price, p.price)`;
}
import { Prisma } from "@prisma/client";

export function saleBranchSql(
  branchId: string | null | undefined,
  tableAlias = "s"
): Prisma.Sql {
  if (!branchId) return Prisma.empty;
  return Prisma.sql`AND ${Prisma.raw(tableAlias)}."branchId" = ${branchId}`;
}

export function expenseBranchSql(
  branchId: string | null | undefined,
  tableAlias = "e"
): Prisma.Sql {
  if (!branchId) return Prisma.empty;
  return Prisma.sql`AND ${Prisma.raw(tableAlias)}."branchId" = ${branchId}`;
}
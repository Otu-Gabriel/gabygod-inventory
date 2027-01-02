import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/utils";
import { formatPaymentMethodLabel } from "@/lib/sale-payments";
import { roundPaymentMix } from "@/lib/payment-mix";
import type { SalePaymentRecord } from "@/lib/sale-payments";
import { saleBranchSql } from "@/lib/branch-sql";

export type InstallmentCashMixRow = {
  method: string;
  label: string;
  amount: number;
};

export type InstallmentCashReceived = {
  total: number;
  downPayments: number;
  collections: number;
  methods: InstallmentCashMixRow[];
};

export async function getInstallmentCashReceived(
  organizationId: string,
  dayStart?: Date,
  dayEnd?: Date,
  branchId?: string | null
): Promise<InstallmentCashReceived> {
  const downDateSql =
    dayStart && dayEnd
      ? Prisma.sql`AND sp."createdAt" >= CAST(${dayStart.toISOString()} AS timestamp) AND sp."createdAt" <= CAST(${dayEnd.toISOString()} AS timestamp)`
      : dayStart
        ? Prisma.sql`AND sp."createdAt" >= CAST(${dayStart.toISOString()} AS timestamp)`
        : dayEnd
          ? Prisma.sql`AND sp."createdAt" <= CAST(${dayEnd.toISOString()} AS timestamp)`
          : Prisma.empty;
  const collectionDateSql =
    dayStart && dayEnd
      ? Prisma.sql`AND c."paidAt" >= CAST(${dayStart.toISOString()} AS timestamp) AND c."paidAt" <= CAST(${dayEnd.toISOString()} AS timestamp)`
      : dayStart
        ? Prisma.sql`AND c."paidAt" >= CAST(${dayStart.toISOString()} AS timestamp)`
        : dayEnd
          ? Prisma.sql`AND c."paidAt" <= CAST(${dayEnd.toISOString()} AS timestamp)`
          : Prisma.empty;
  const [downRows, collectionRows] = await Promise.all([
    prisma.$queryRaw<Array<{ method: string; amount: number }>>`
      SELECT sp.method AS method, COALESCE(SUM(sp.amount), 0)::float AS amount
      FROM "SalePayment" sp
      INNER JOIN "Sale" s ON s.id = sp."saleId"
      INNER JOIN "InstallmentPlan" ip ON ip."saleId" = s.id
      WHERE s."organizationId" = ${organizationId}
        AND sp.amount > 0
        ${downDateSql}
        ${saleBranchSql(branchId)}
      GROUP BY sp.method
    `,
    prisma.$queryRaw<Array<{ method: string; amount: number }>>`
      SELECT l.method AS method, COALESCE(SUM(l.amount), 0)::float AS amount
      FROM "InstallmentCollectionLine" l
      INNER JOIN "InstallmentCollection" c ON c.id = l."collectionId"
      INNER JOIN "InstallmentPlan" ip ON ip.id = c."installmentPlanId"
      INNER JOIN "Sale" s ON s.id = ip."saleId"
      WHERE s."organizationId" = ${organizationId}
        AND l.amount > 0
        ${collectionDateSql}
        ${saleBranchSql(branchId)}
      GROUP BY l.method
    `,
  ]);

  const downPayments = roundMoney(
    downRows.reduce((sum, row) => sum + Number(row.amount), 0)
  );
  const collections = roundMoney(
    collectionRows.reduce((sum, row) => sum + Number(row.amount), 0)
  );

  const combined = new Map<string, number>();
  for (const row of [...downRows, ...collectionRows]) {
    const method = row.method || "other";
    combined.set(method, (combined.get(method) ?? 0) + Number(row.amount));
  }

  const methods = roundPaymentMix(
    Array.from(combined.entries()).map(([method, amount]) => ({
      method,
      amount,
    }))
  ).map((row) => ({
    method: row.method,
    label: formatPaymentMethodLabel(row.method),
    amount: row.amount,
  }));

  return {
    total: roundMoney(downPayments + collections),
    downPayments,
    collections,
    methods,
  };
}

export function collectionLinesForSave(
  payments: SalePaymentRecord[]
): Array<{ method: string; amount: number; sortOrder: number }> {
  return payments
    .filter((payment) => payment.amount > 0)
    .map((payment, index) => ({
      method: payment.method,
      amount: roundMoney(payment.amount),
      sortOrder: index,
    }));
}


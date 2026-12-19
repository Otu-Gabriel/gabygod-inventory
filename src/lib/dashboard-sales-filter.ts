/** Sale statuses counted on the dashboard (excludes pending/cancelled/returned). */
export const DASHBOARD_SALE_STATUSES = ["completed", "installment"] as const;

export function dashboardSaleWhere(
  organizationId: string,
  saleDate?: { gte: Date; lte: Date },
  branchId?: string | null
) {
  return {
    organizationId,
    status: { in: [...DASHBOARD_SALE_STATUSES] },
    ...(branchId ? { branchId } : {}),
    ...(saleDate ? { saleDate } : {}),
  };
}

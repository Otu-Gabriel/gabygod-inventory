export type ReportFetchResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function fetchReportData<T = Record<string, unknown>>(
  type: string,
  startDate: string,
  endDate: string,
  branchId?: string,
  options?: { useCookieOnly?: boolean }
): Promise<ReportFetchResult<T>> {
  try {
    const params = new URLSearchParams({ type });
    if (startDate) params.append("startDate", startDate);
    if (endDate) params.append("endDate", endDate);
    if (!options?.useCookieOnly && branchId) {
      params.append("branchId", branchId);
    }

    const response = await fetch(`/api/reports?${params.toString()}`);
    const result = await response.json();

    if (!response.ok) {
      return {
        ok: false,
        error:
          typeof result.error === "string"
            ? result.error
            : "Failed to load report",
      };
    }

    if (result?.error && !result?.summary) {
      return {
        ok: false,
        error: String(result.error),
      };
    }

    return { ok: true, data: result as T };
  } catch {
    return { ok: false, error: "Failed to load report" };
  }
}

export const EMPTY_SALES_SUMMARY = {
  totalRevenue: 0,
  totalOrders: 0,
  averageOrderValue: 0,
  fullPaymentRevenue: 0,
  installmentRevenue: 0,
  fullPaymentOrders: 0,
  installmentOrders: 0,
  installmentCollected: 0,
};

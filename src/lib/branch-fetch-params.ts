/**
 * Append active branch to API query params.
 * When useCookieOnly is true (navbar branch-changed event), omit branchId so the server reads the fresh cookie.
 */
export function appendActiveBranchId(
  params: URLSearchParams,
  branchId: string | undefined,
  options?: { useCookieOnly?: boolean }
) {
  if (options?.useCookieOnly) return;
  if (branchId) {
    params.set("branchId", branchId);
  }
}
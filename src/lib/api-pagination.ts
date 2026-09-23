export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 10;

export function parsePageLimit(
  searchParams: URLSearchParams,
  defaults: { page?: number; limit?: number } = {}
) {
  const defaultPage = defaults.page ?? 1;
  const defaultLimit = defaults.limit ?? DEFAULT_PAGE_SIZE;
  const pageRaw = Number.parseInt(searchParams.get("page") || "", 10);
  const limitRaw = Number.parseInt(searchParams.get("limit") || "", 10);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : defaultPage;
  const limit = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : defaultLimit)
  );
  return { page, limit, skip: (page - 1) * limit };
}

/** Default rows shown on first load for snapshot inventory tables. */
export const SNAPSHOT_CATEGORY_PAGE_SIZE = 20;
export const SNAPSHOT_LINES_PAGE_SIZE = 50;

export function parseSnapshotPaginationParams(searchParams: URLSearchParams) {
  const full = searchParams.get("full") === "true";

  if (full) {
    return {
      full: true,
      categoriesOffset: 0,
      categoriesLimit: Number.MAX_SAFE_INTEGER,
      linesOffset: 0,
      linesLimit: Number.MAX_SAFE_INTEGER,
    };
  }

  const categoriesLimitRaw = searchParams.get("categoriesLimit");
  const linesLimitRaw = searchParams.get("linesLimit");

  const categoriesLimit =
    categoriesLimitRaw === null
      ? SNAPSHOT_CATEGORY_PAGE_SIZE
      : Math.min(200, Math.max(0, Number(categoriesLimitRaw)));
  const linesLimit =
    linesLimitRaw === null
      ? SNAPSHOT_LINES_PAGE_SIZE
      : Math.min(200, Math.max(0, Number(linesLimitRaw)));
  const categoriesOffset = Math.max(
    0,
    Number(searchParams.get("categoriesOffset") ?? 0)
  );
  const linesOffset = Math.max(0, Number(searchParams.get("linesOffset") ?? 0));

  return {
    full: false,
    categoriesOffset,
    categoriesLimit,
    linesOffset,
    linesLimit,
  };
}

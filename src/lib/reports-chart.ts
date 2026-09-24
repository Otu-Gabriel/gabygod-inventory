/**
 * Compact chart sizing for Reports tabs — shorter charts keep the page scannable.
 */
export const REPORT_CHART_HEIGHT = 200;

/** Space reserved under angled category/name labels so the plot area stays usable. */
export const REPORT_CHART_ANGLED_XAXIS_HEIGHT = 72;

export const REPORT_PIE_OUTER_RADIUS = 82;
export const REPORT_PIE_INNER_RADIUS = 32;

/** Solid pie charts (no donut hole). */
export const REPORT_PIE_OUTER_RADIUS_SOLID = 72;

/** Report summary KPI tiles: 2 per row on mobile, 4 on large screens. */
export { dashboardKpiGridClass as reportMetricGridClass } from "@/lib/dashboard-card";

/** Inventory report KPI tiles: 2 on mobile, 5 from sm breakpoint up. */
export const reportInventoryMetricGridClass =
  "grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-5 sm:gap-3";

/** Sales report KPI tiles: revenue, orders, AOV + drawer card. */
export const reportSalesMetricGridClass =
  "grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4 md:grid-rows-2 [grid-template-areas:'rev_orders'_'aov_aov'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'aov_aov_drawer_drawer'] sm:gap-3";

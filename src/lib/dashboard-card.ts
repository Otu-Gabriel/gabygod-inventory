/** Page shell spacing for tenant dashboard views. */
export const dashboardPageSpacingClass = "space-y-4";

export const dashboardPageTitleClass =
  "text-sm font-semibold tracking-tight text-foreground sm:text-base";

export const dashboardPageSubtitleClass =
  "text-[0.65rem] text-muted-foreground sm:text-xs";

/** Section cards: tables, charts, filters (matches dashboard home lists / charts). */
export const dashboardSectionCardClass =
  "min-w-0 overflow-hidden bg-card border-border/80 shadow-sm";

/** Header row for section cards (titles + optional trailing icon/actions). */
export const dashboardSectionCardHeaderPadding =
  "p-2.5 pb-1.5 sm:p-4 sm:pb-2";

export const dashboardSectionCardHeaderClass =
  `flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 ${dashboardSectionCardHeaderPadding}`;

/** Title in section card headers. */
export const dashboardSectionCardTitleClass =
  "text-xs font-semibold leading-tight tracking-tight text-foreground sm:text-sm";

/** Table body wrapper used under section headers (flush horizontal on mobile). */
export const dashboardSectionTableContentClass =
  "min-w-0 px-0 pb-3 pt-0 sm:px-4";

/** Chart body padding inside section cards (dashboard home charts). */
export const dashboardSectionChartContentClass =
  "min-w-0 px-2.5 pb-2.5 pt-0 sm:px-4";

/** Compact chart height used on dashboard home. */
export const dashboardChartHeight = 168;

/** KPI / metric tiles — aligns with dashboard `StatCard` footprint. */
export const dashboardKpiCardClass =
  "flex min-h-[96px] flex-col bg-card border-border/80 shadow-sm";

export const dashboardKpiCardHeaderClass =
  "flex flex-row items-center justify-between space-y-0 px-2.5 pb-0.5 pt-2.5";

export const dashboardKpiCardTitleClass =
  "font-medium leading-tight text-muted-foreground text-[0.6rem] sm:text-[0.65rem]";

export const dashboardKpiCardContentClass = "px-2.5 pb-2.5 pt-0";

export const dashboardKpiValueClass =
  "text-sm font-bold tabular-nums tracking-tight text-foreground sm:text-base";

export const dashboardKpiSubtextClass =
  "mt-0.5 text-[0.6rem] font-medium sm:text-[0.65rem]";

export const dashboardKpiIconClass = "h-6 w-6";

export const dashboardSectionIconClass = "h-6 w-6";

/** Form / settings cards — compact padding aligned with other dashboard pages. */
export const dashboardFormCardClass = dashboardSectionCardClass;

export const dashboardFormCardHeaderClass =
  "flex flex-col space-y-1 p-2.5 pb-1 sm:p-4 sm:pb-1.5";

export const dashboardFormCardTitleClass = dashboardSectionCardTitleClass;

export const dashboardFormCardDescriptionClass = dashboardPageSubtitleClass;

export const dashboardFormCardContentClass =
  "space-y-3 px-2.5 pb-2.5 pt-0 sm:space-y-4 sm:px-4";

export const dashboardSettingsTabContentClass = "mt-4";

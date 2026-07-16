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

/** Page title row with optional trailing actions (stacks on mobile). */
export const dashboardPageHeaderClass =
  "flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4";

/** Trailing action buttons on page headers and card toolbars. */
export const dashboardPageHeaderActionsClass =
  "flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end";

/** KPI / metric tile grids: 2 per row on mobile, 4 on large screens. */
export const dashboardKpiGridClass =
  "grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4 lg:gap-4";

/** Import + Export side-by-side on mobile (one row). */
export const dashboardImportExportRowClass =
  "grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-row sm:items-center sm:gap-2";

/** Toolbar button groups inside section cards (Add, Import, Export, etc.). */
export const dashboardToolbarActionsClass =
  "flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center";

/** Horizontally scrollable tab bar on small screens; wraps on larger breakpoints. */
export const dashboardTabsListClass =
  "flex h-auto w-full min-w-0 flex-nowrap items-center justify-start gap-1 overflow-x-auto rounded-md bg-muted p-1 text-muted-foreground [-ms-overflow-style:none] [scrollbar-width:none] sm:h-10 sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden";

/** Tab triggers sized for touch and horizontal scroll on mobile. */
export const dashboardTabsTriggerClass = "shrink-0 px-3 py-2 text-xs sm:text-sm";

/** Table card header: title/actions row + full-width filters below (inventory pattern). */
export const dashboardTableCardHeaderClass =
  "space-y-4 p-2.5 pb-3 sm:p-4 sm:pb-4";

/** Table body when filters sit in the card header above (adds gap + divider). */
export const dashboardFilteredTableContentClass =
  "min-w-0 border-t border-border/60 px-0 pb-3 pt-3 sm:px-4 sm:pt-4";

/** Filter fields row inside CollapsibleFilterPanel. */
export const dashboardTableFiltersClass =
  "flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center";

export const dashboardTableFilterSearchClass =
  "relative min-w-0 flex-1 sm:min-w-[220px] sm:max-w-md";

export const dashboardTableFilterSelectsClass =
  "flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center sm:gap-2";

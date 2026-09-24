import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";

/** Primary tenant routes in sidebar order (first match wins for post-login landing). */
export const TENANT_NAV_ROUTES: ReadonlyArray<{
  href: string;
  permission: Permission | null;
}> = [
  { href: "/", permission: Permission.VIEW_DASHBOARD },
  { href: "/sales", permission: Permission.VIEW_SALES },
  { href: "/installments", permission: Permission.VIEW_INSTALLMENTS },
  { href: "/inventory", permission: Permission.VIEW_INVENTORY },
  { href: "/categories", permission: Permission.VIEW_CATEGORIES },
  { href: "/brands", permission: Permission.VIEW_BRANDS },
  { href: "/customers", permission: Permission.VIEW_CUSTOMERS },
  { href: "/expenses", permission: Permission.VIEW_EXPENSES },
  { href: "/reports", permission: Permission.VIEW_REPORTS },
  { href: "/snapshots", permission: Permission.VIEW_INVENTORY_SNAPSHOTS },
  { href: "/history", permission: Permission.VIEW_AUDIT_LOGS },
  { href: "/users", permission: Permission.MANAGE_USERS },
  { href: "/employees", permission: Permission.VIEW_EMPLOYEES },
  { href: "/settings", permission: null },
];

const FALLBACK_TENANT_ROUTE = "/settings";

/**
 * Returns the first app page the user may open after sign-in, following sidebar order.
 */
export function getDefaultTenantRoute(
  permissions: Permission[] | undefined | null
): string {
  const perms = permissions ?? [];

  for (const route of TENANT_NAV_ROUTES) {
    if (route.permission === null) {
      return route.href;
    }
    if (hasPermission(perms, route.permission)) {
      return route.href;
    }
  }

  return FALLBACK_TENANT_ROUTE;
}

/**
 * When visiting a route the user cannot access, redirect to the next allowed page.
 */
export function getTenantRouteFallback(
  permissions: Permission[] | undefined | null,
  deniedHref: string
): string {
  const perms = permissions ?? [];
  let passedDenied = false;

  for (const route of TENANT_NAV_ROUTES) {
    if (route.href === deniedHref) {
      passedDenied = true;
      continue;
    }
    if (!passedDenied) continue;

    if (route.permission === null || hasPermission(perms, route.permission)) {
      return route.href;
    }
  }

  return getDefaultTenantRoute(perms);
}

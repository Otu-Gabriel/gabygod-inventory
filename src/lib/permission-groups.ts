import { Permission } from "@prisma/client";

/**
 * Grouped permissions for user management UI (Add/Edit user).
 * Must cover every value in `enum Permission` in prisma/schema.prisma — the modals
 * only render checkboxes from this map, not from `Object.values(Permission)` alone.
 */
export const permissionGroups: Record<string, Permission[]> = {
  Dashboard: [Permission.VIEW_DASHBOARD],
  Sales: [
    Permission.VIEW_SALES,
    Permission.CREATE_SALES,
    Permission.EDIT_SALES,
    Permission.DELETE_SALES,
    Permission.TOGGLE_RECEIPT_DISCOUNT,
  ],
  Inventory: [
    Permission.VIEW_INVENTORY,
    Permission.CREATE_INVENTORY,
    Permission.EDIT_INVENTORY,
    Permission.DELETE_INVENTORY,
    Permission.VIEW_PRODUCT_COST,
    Permission.EDIT_PRODUCT_COST,
  ],
  Categories: [
    Permission.VIEW_CATEGORIES,
    Permission.CREATE_CATEGORIES,
    Permission.EDIT_CATEGORIES,
    Permission.DELETE_CATEGORIES,
  ],
  Brands: [
    Permission.VIEW_BRANDS,
    Permission.CREATE_BRANDS,
    Permission.EDIT_BRANDS,
    Permission.DELETE_BRANDS,
  ],
  Customers: [
    Permission.VIEW_CUSTOMERS,
    Permission.CREATE_CUSTOMERS,
    Permission.EDIT_CUSTOMERS,
    Permission.DELETE_CUSTOMERS,
  ],
  Expenses: [
    Permission.VIEW_EXPENSES,
    Permission.CREATE_EXPENSES,
    Permission.EDIT_EXPENSES,
    Permission.DELETE_EXPENSES,
  ],
  "Installments & payments": [
    Permission.VIEW_INSTALLMENTS,
    Permission.CREATE_INSTALLMENTS,
    Permission.RECORD_PAYMENTS,
    Permission.MANAGE_INSTALLMENTS,
  ],
  Employees: [
    Permission.VIEW_EMPLOYEES,
    Permission.CREATE_EMPLOYEES,
    Permission.EDIT_EMPLOYEES,
    Permission.DELETE_EMPLOYEES,
  ],
  Reports: [Permission.VIEW_REPORTS, Permission.EXPORT_REPORTS],
  Snapshots: [
    Permission.VIEW_INVENTORY_SNAPSHOTS,
    Permission.CREATE_INVENTORY_SNAPSHOT,
    Permission.DELETE_INVENTORY_SNAPSHOT,
  ],
  "Audit trail": [Permission.VIEW_AUDIT_LOGS],
  Profile: [Permission.EDIT_OWN_PROFILE, Permission.VIEW_ACCOUNT_INFO],
  "System & settings": [
    Permission.VIEW_SETTINGS,
    Permission.MANAGE_SYSTEM_SETTINGS,
  ],
  Branches: [
    Permission.MANAGE_BRANCHES,
    Permission.VIEW_ALL_BRANCHES,
  ],
  Users: [Permission.MANAGE_USERS],
  Administrative: [Permission.FULL_ACCESS],
};

/** Human-readable labels for permission checkboxes (fallback: underscore → space). */
export const permissionLabels: Partial<Record<Permission, string>> = {
  [Permission.VIEW_INVENTORY_SNAPSHOTS]: "View snapshots",
  [Permission.CREATE_INVENTORY_SNAPSHOT]: "Create snapshots",
  [Permission.DELETE_INVENTORY_SNAPSHOT]: "Delete snapshots",
  [Permission.VIEW_REPORTS]: "View reports",
  [Permission.EXPORT_REPORTS]: "Export reports",
  [Permission.MANAGE_BRANCHES]: "Manage branches",
  [Permission.VIEW_ALL_BRANCHES]: "View all branches & consolidated reports",
  [Permission.FULL_ACCESS]: "Full access",
  [Permission.TOGGLE_RECEIPT_DISCOUNT]: "Toggle receipt discount/markup",
};

export function formatPermissionLabel(permission: Permission): string {
  return (
    permissionLabels[permission] ??
    permission.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

/** Flat list of every permission shown in the Users UI — useful for validation. */
export const allGroupedPermissions = Object.values(permissionGroups).flat();

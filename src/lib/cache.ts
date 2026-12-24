import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { Permission, Role } from "@prisma/client";
import { listAccessibleBranches } from "@/lib/branch";
import { userSeesAllBranches } from "@/lib/branch";
import { userCanManageBranches } from "@/lib/branch";

const REVALIDATE_SECONDS = 60;

/** Organization settings (tenant-scoped, cached 60s). */
export const getCachedOrganizationSettings = unstable_cache(
  async (organizationId: string) => {
    return prisma.organizationSettings.findUnique({
      where: { organizationId },
      select: {
        id: true,
        organizationId: true,
        companyName: true,
        logoUrl: true,
        faviconUrl: true,
        businessAddress: true,
        businessPhone: true,
        currency: true,
        dateFormat: true,
        timeFormat: true,
        language: true,
        uiFontScale: true,
        dailySummaryEnabled: true,
        dailySummaryEmail: true,
        dailySummaryTime: true,
        dailySummaryTimezone: true,
        autoSnapshotEnabled: true,
        autoSnapshotFrequency: true,
        autoSnapshotType: true,
        autoSnapshotTime: true,
        autoSnapshotTimezone: true,
        autoSnapshotDayOfMonth: true,
        autoSnapshotDayOfWeek: true,
        autoSnapshotIncludeCost: true,
        showReceiptDiscount: true,
      },
    });
  },
  ["org-settings"],
  { revalidate: REVALIDATE_SECONDS, tags: ["org-settings"] }
);

/** Active plans (platform-scoped, cached 60s). */
export const getCachedPlans = unstable_cache(
  async () => {
    return prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        description: true,
        amount: true,
        currency: true,
        interval: true,
        maxUsers: true,
        maxProducts: true,
        maxEmployees: true,
        allowExports: true,
        allowReports: true,
        allowInstallments: true,
        allowAuditLogs: true,
        isDefault: true,
      },
    });
  },
  ["platform-plans"],
  { revalidate: REVALIDATE_SECONDS, tags: ["platform-plans"] }
);

/** Tenant categories (cached 60s). */
export const getCachedCategories = unstable_cache(
  async (organizationId: string) => {
    return prisma.category.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, description: true },
    });
  },
  ["org-categories"],
  { revalidate: REVALIDATE_SECONDS, tags: ["org-categories"] }
);

/** Tenant brands (cached 60s). */
export const getCachedBrands = unstable_cache(
  async (organizationId: string) => {
    return prisma.brand.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        description: true,
        categoryId: true,
        category: { select: { id: true, name: true } },
      },
    });
  },
  ["org-brands"],
  { revalidate: REVALIDATE_SECONDS, tags: ["org-brands"] }
);

/** Tenant branches with user access scope (cached 60s). */
export const getCachedBranches = unstable_cache(
  async (
    organizationId: string,
    userId: string,
    userRole: Role,
    userPermissions: Permission[],
    manageable: boolean
  ): Promise<Array<{ id: string; name: string; isDefault?: boolean }>> => {
    const seesAll = userSeesAllBranches(userRole, userPermissions);
    if (manageable && seesAll) {
      const rows = await prisma.branch.findMany({
        where: { organizationId },
        orderBy: [{ isDefault: "desc" }, { name: "asc" }],
        select: { id: true, name: true, isDefault: true },
      });
      return rows.map((r) => ({ id: r.id, name: r.name, isDefault: r.isDefault }));
    }
    const rows = await listAccessibleBranches(
      organizationId,
      userId,
      userRole,
      userPermissions
    );
    return rows.map((r) => ({ id: r.id, name: r.name, isDefault: r.isDefault }));
  },
  ["org-branches"],
  { revalidate: REVALIDATE_SECONDS, tags: ["org-branches"] }
);

/** User permissions + role (cached 60s). */
export const getCachedUser = unstable_cache(
  async (userId: string) => {
    return prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        permissions: true,
        platformPermissions: true,
        organizationId: true,
        lastActiveBranchId: true,
      },
    });
  },
  ["user-permissions"],
  { revalidate: REVALIDATE_SECONDS, tags: ["user-permissions"] }
);

export const CACHE_TAGS = {
  ORG_SETTINGS: "org-settings",
  PLATFORM_PLANS: "platform-plans",
  ORG_CATEGORIES: "org-categories",
  ORG_BRANDS: "org-brands",
  ORG_BRANCHES: "org-branches",
  USER_PERMISSIONS: "user-permissions",
} as const;

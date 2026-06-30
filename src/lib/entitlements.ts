import { prisma } from "./prisma";
import {
  parseOrganizationLimits,
  type OrganizationLimits,
} from "./organization-limits";

export type LimitFeature =
  | "users"
  | "products"
  | "employees"
  | "exports"
  | "reports"
  | "installments"
  | "auditLogs";

export async function getOrganizationLimits(
  organizationId: string
): Promise<OrganizationLimits> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { limits: true },
  });
  return (
    parseOrganizationLimits(org?.limits) ?? {
      maxUsers: null,
      maxProducts: null,
      maxEmployees: null,
      allowExports: true,
      allowReports: true,
      allowInstallments: true,
      allowAuditLogs: true,
    }
  );
}

export async function checkLimit(
  organizationId: string,
  feature: LimitFeature
): Promise<{ allowed: boolean; message?: string; current?: number; max?: number | null }> {
  const limits = await getOrganizationLimits(organizationId);

  switch (feature) {
    case "exports":
      return limits.allowExports
        ? { allowed: true }
        : { allowed: false, message: "Exports are not available on your plan" };
    case "reports":
      return limits.allowReports
        ? { allowed: true }
        : { allowed: false, message: "Reports are not available on your plan" };
    case "installments":
      return limits.allowInstallments
        ? { allowed: true }
        : { allowed: false, message: "Installments are not available on your plan" };
    case "auditLogs":
      return limits.allowAuditLogs
        ? { allowed: true }
        : { allowed: false, message: "Audit logs are not available on your plan" };
    case "users": {
      if (limits.maxUsers == null) return { allowed: true };
      const count = await prisma.user.count({
        where: { organizationId, userKind: "TENANT_USER" },
      });
      return count >= limits.maxUsers
        ? {
            allowed: false,
            message: `User limit reached (${limits.maxUsers})`,
            current: count,
            max: limits.maxUsers,
          }
        : { allowed: true, current: count, max: limits.maxUsers };
    }
    case "products": {
      if (limits.maxProducts == null) return { allowed: true };
      const count = await prisma.product.count({ where: { organizationId } });
      return count >= limits.maxProducts
        ? {
            allowed: false,
            message: `Product limit reached (${limits.maxProducts})`,
            current: count,
            max: limits.maxProducts,
          }
        : { allowed: true, current: count, max: limits.maxProducts };
    }
    case "employees": {
      if (limits.maxEmployees == null) return { allowed: true };
      const count = await prisma.employee.count({ where: { organizationId } });
      return count >= limits.maxEmployees
        ? {
            allowed: false,
            message: `Employee limit reached (${limits.maxEmployees})`,
            current: count,
            max: limits.maxEmployees,
          }
        : { allowed: true, current: count, max: limits.maxEmployees };
    }
    default:
      return { allowed: true };
  }
}

export async function requireLimit(
  organizationId: string,
  feature: LimitFeature
): Promise<void> {
  const result = await checkLimit(organizationId, feature);
  if (!result.allowed) {
    throw new Error(result.message ?? "Plan limit reached");
  }
}

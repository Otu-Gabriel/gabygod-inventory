import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuditAction, AuditEntity, Permission, Role } from "@prisma/client";
import { formatCurrencyWithSettings } from "@/lib/formatting";
import { resolveBranchScope } from "@/lib/branch";

export type AuditMetadata = {
  ipAddress?: string;
  userAgent?: string;
  branchId?: string | null;
};

export type TenantAuditContext = {
  organizationId: string;
  userId: string;
  role: Role;
  permissions: Permission[];
};

export function tenantAuditContext(ctx: {
  organizationId: string;
  userId: string;
  userRole: Role;
  userPermissions: Permission[];
}): TenantAuditContext {
  return {
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    role: ctx.userRole,
    permissions: ctx.userPermissions,
  };
}

interface AuditLogData {
  userId: string;
  organizationId?: string | null;
  branchId?: string | null;
  action: AuditAction;
  entity: AuditEntity;
  entityId?: string;
  description: string;
  details?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

async function formatAmountForUser(userId: string, amount: number): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { organizationId: true },
  });
  return formatCurrencyWithSettings(amount, user?.organizationId ?? undefined);
}

/**
 * Creates an audit log entry
 * This function should be called after successful operations
 */
export async function createAuditLog(data: AuditLogData): Promise<void> {
  try {
    let organizationId = data.organizationId;
    if (organizationId === undefined) {
      const user = await prisma.user.findUnique({
        where: { id: data.userId },
        select: { organizationId: true },
      });
      organizationId = user?.organizationId ?? null;
    }

    await prisma.auditLog.create({
      data: {
        organizationId: organizationId ?? null,
        branchId: data.branchId ?? null,
        userId: data.userId,
        action: data.action,
        entity: data.entity,
        entityId: data.entityId,
        description: data.description,
        details: data.details || {},
        ipAddress: data.ipAddress || null,
        userAgent: data.userAgent || null,
      },
    });
  } catch (error) {
    // If branchId column doesn't exist (schema drift), retry without it
    if (
      error instanceof Error &&
      (error as any)?.code === "P2022" &&
      (error as any)?.meta?.column === "branchId"
    ) {
      try {
        let organizationId = data.organizationId;
        if (organizationId === undefined) {
          const user = await prisma.user.findUnique({
            where: { id: data.userId },
            select: { organizationId: true },
          });
          organizationId = user?.organizationId ?? null;
        }

        await prisma.auditLog.create({
          data: {
            organizationId: organizationId ?? null,
            userId: data.userId,
            action: data.action,
            entity: data.entity,
            entityId: data.entityId,
            description: data.description,
            details: data.details || {},
            ipAddress: data.ipAddress || null,
            userAgent: data.userAgent || null,
          },
        });
        return;
      } catch (retryError) {
        console.error("Failed to create audit log (retry):", retryError);
        return;
      }
    }
    // Don't throw errors for audit logging failures - log to console instead
    console.error("Failed to create audit log:", error);
  }
}

/**
 * Resolve branch id for audit from active cookie/query scope.
 * Consolidated (all) scope stores null; single branch stores that branch id.
 */
export async function buildAuditMetadata(
  request: Request | undefined,
  ctx?: TenantAuditContext,
  options?: { branchId?: string | null }
): Promise<AuditMetadata> {
  const base = request ? getRequestMetadata(request) : {};
  let branchId = options?.branchId;
  if (branchId === undefined && ctx && request) {
    try {
      const scope = await resolveBranchScope({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        role: ctx.role,
        permissions: ctx.permissions,
        request: request as NextRequest,
        allowConsolidated: true,
      });
      branchId = scope.mode === "branch" ? scope.branchId : null;
    } catch {
      branchId = null;
    }
  }
  return {
    ...base,
    ...(branchId !== undefined ? { branchId: branchId ?? null } : {}),
  };
}

export function getRequestMetadata(request: Request): {
  ipAddress: string | undefined;
  userAgent: string | undefined;
} {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const userAgent = request.headers.get("user-agent");

  return {
    ipAddress: forwardedFor || realIp || undefined,
    userAgent: userAgent || undefined,
  };
}

/**
 * Helper function to create audit logs for common operations
 * All methods accept optional ipAddress and userAgent parameters
 */
export const auditLogger = {
  async productCreated(
    userId: string,
    productId: string,
    productName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.CREATE,
      entity: AuditEntity.PRODUCT,
      entityId: productId,
      description: `Created product: ${productName}`,
      details: { productId, productName },
      ...metadata,
    });
  },

  async productUpdated(
    userId: string,
    productId: string,
    productName: string,
    changes?: Record<string, any>,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.UPDATE,
      entity: AuditEntity.PRODUCT,
      entityId: productId,
      description: `Updated product: ${productName}`,
      details: { productId, productName, changes },
      ...metadata,
    });
  },

  async productDeleted(
    userId: string,
    productId: string,
    productName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.DELETE,
      entity: AuditEntity.PRODUCT,
      entityId: productId,
      description: `Deleted product: ${productName}`,
      details: { productId, productName },
      ...metadata,
    });
  },

  async saleCreated(
    userId: string,
    saleId: string,
    saleNumber: string,
    totalAmount: number,
    metadata?: AuditMetadata
  ) {
    const formattedAmount = await formatAmountForUser(userId, totalAmount);
    await createAuditLog({
      userId,
      action: AuditAction.CREATE,
      entity: AuditEntity.SALE,
      entityId: saleId,
      description: `Created sale: ${saleNumber} (Total: ${formattedAmount})`,
      details: { saleId, saleNumber, totalAmount },
      ...metadata,
    });
  },

  async saleUpdated(
    userId: string,
    saleId: string,
    saleNumber: string,
    changes?: Record<string, any>,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.UPDATE,
      entity: AuditEntity.SALE,
      entityId: saleId,
      description: `Updated sale: ${saleNumber}`,
      details: { saleId, saleNumber, changes },
      ...metadata,
    });
  },

  async saleDeleted(
    userId: string,
    saleId: string,
    saleNumber: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.DELETE,
      entity: AuditEntity.SALE,
      entityId: saleId,
      description: `Deleted sale: ${saleNumber}`,
      details: { saleId, saleNumber },
      ...metadata,
    });
  },

  async employeeCreated(
    userId: string,
    employeeId: string,
    employeeName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.CREATE,
      entity: AuditEntity.EMPLOYEE,
      entityId: employeeId,
      description: `Created employee: ${employeeName}`,
      details: { employeeId, employeeName },
      ...metadata,
    });
  },

  async employeeUpdated(
    userId: string,
    employeeId: string,
    employeeName: string,
    changes?: Record<string, any>,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.UPDATE,
      entity: AuditEntity.EMPLOYEE,
      entityId: employeeId,
      description: `Updated employee: ${employeeName}`,
      details: { employeeId, employeeName, changes },
      ...metadata,
    });
  },

  async employeeDeleted(
    userId: string,
    employeeId: string,
    employeeName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.DELETE,
      entity: AuditEntity.EMPLOYEE,
      entityId: employeeId,
      description: `Deleted employee: ${employeeName}`,
      details: { employeeId, employeeName },
      ...metadata,
    });
  },

  async userCreated(
    userId: string,
    newUserId: string,
    userName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.CREATE,
      entity: AuditEntity.USER,
      entityId: newUserId,
      description: `Created user: ${userName}`,
      details: { userId: newUserId, userName },
      ...metadata,
    });
  },

  async userUpdated(
    userId: string,
    targetUserId: string,
    userName: string,
    changes?: Record<string, any>,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.UPDATE,
      entity: AuditEntity.USER,
      entityId: targetUserId,
      description: `Updated user: ${userName}`,
      details: { userId: targetUserId, userName, changes },
      ...metadata,
    });
  },

  async userDeleted(
    userId: string,
    targetUserId: string,
    userName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.DELETE,
      entity: AuditEntity.USER,
      entityId: targetUserId,
      description: `Deleted user: ${userName}`,
      details: { userId: targetUserId, userName },
      ...metadata,
    });
  },

  async categoryCreated(
    userId: string,
    categoryId: string,
    categoryName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.CREATE,
      entity: AuditEntity.CATEGORY,
      entityId: categoryId,
      description: `Created category: ${categoryName}`,
      details: { categoryId, categoryName },
      ...metadata,
    });
  },

  async categoryUpdated(
    userId: string,
    categoryId: string,
    categoryName: string,
    changes?: Record<string, any>,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.UPDATE,
      entity: AuditEntity.CATEGORY,
      entityId: categoryId,
      description: `Updated category: ${categoryName}`,
      details: { categoryId, categoryName, changes },
      ...metadata,
    });
  },

  async categoryDeleted(
    userId: string,
    categoryId: string,
    categoryName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.DELETE,
      entity: AuditEntity.CATEGORY,
      entityId: categoryId,
      description: `Deleted category: ${categoryName}`,
      details: { categoryId, categoryName },
      ...metadata,
    });
  },

  async brandCreated(
    userId: string,
    brandId: string,
    brandName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.CREATE,
      entity: AuditEntity.BRAND,
      entityId: brandId,
      description: `Created brand: ${brandName}`,
      details: { brandId, brandName },
      ...metadata,
    });
  },

  async brandUpdated(
    userId: string,
    brandId: string,
    brandName: string,
    changes?: Record<string, any>,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.UPDATE,
      entity: AuditEntity.BRAND,
      entityId: brandId,
      description: `Updated brand: ${brandName}`,
      details: { brandId, brandName, changes },
      ...metadata,
    });
  },

  async brandDeleted(
    userId: string,
    brandId: string,
    brandName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.DELETE,
      entity: AuditEntity.BRAND,
      entityId: brandId,
      description: `Deleted brand: ${brandName}`,
      details: { brandId, brandName },
      ...metadata,
    });
  },

  async profileUpdated(
    userId: string,
    changes?: Record<string, any>,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.UPDATE,
      entity: AuditEntity.PROFILE,
      entityId: userId,
      description: `Updated profile information`,
      details: { changes },
      ...metadata,
    });
  },

  async passwordChanged(
    userId: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.PASSWORD_CHANGE,
      entity: AuditEntity.PROFILE,
      entityId: userId,
      description: `Changed password`,
      ...metadata,
    });
  },

  async permissionChanged(
    userId: string,
    targetUserId: string,
    userName: string,
    oldPermissions: string[],
    newPermissions: string[],
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.PERMISSION_CHANGE,
      entity: AuditEntity.USER,
      entityId: targetUserId,
      description: `Changed permissions for user: ${userName}`,
      details: { targetUserId, userName, oldPermissions, newPermissions },
    });
  },

  async installmentCreated(
    userId: string,
    installmentId: string,
    saleNumber: string
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.CREATE,
      entity: AuditEntity.INSTALLMENT,
      entityId: installmentId,
      description: `Created installment plan for sale: ${saleNumber}`,
      details: { installmentId, saleNumber },
    });
  },

  async paymentRecorded(
    userId: string,
    paymentId: string,
    installmentPlanId: string,
    amount: number,
    metadata?: AuditMetadata
  ) {
    const formattedAmount = await formatAmountForUser(userId, amount);
    await createAuditLog({
      userId,
      action: AuditAction.CREATE,
      entity: AuditEntity.INSTALLMENT_PAYMENT,
      entityId: paymentId,
      description: `Recorded payment: ${formattedAmount}`,
      details: { paymentId, installmentPlanId, amount },
      ...metadata,
    });
  },

  async stockAdded(
    userId: string,
    productId: string,
    productName: string,
    stockDetails: {
      quantityAdded: number;
      previousStock: number;
      newStock: number;
      notes?: string | null;
    },
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.UPDATE,
      entity: AuditEntity.PRODUCT,
      entityId: productId,
      description: `Added ${stockDetails.quantityAdded} units to ${productName} (${stockDetails.previousStock} → ${stockDetails.newStock})`,
      details: {
        productId,
        productName,
        type: "stock_addition",
        quantityAdded: stockDetails.quantityAdded,
        previousStock: stockDetails.previousStock,
        newStock: stockDetails.newStock,
        notes: stockDetails.notes,
      },
      ...metadata,
    });
  },

  async stockTransferred(
    userId: string,
    transferId: string,
    details: {
      productId: string;
      productName: string;
      sku: string;
      quantity: number;
      fromBranchId: string;
      fromBranchName: string;
      toBranchId: string;
      toBranchName: string;
      note?: string | null;
    },
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.UPDATE,
      entity: AuditEntity.PRODUCT,
      entityId: details.productId,
      description: `Transferred ${details.quantity} × ${details.productName} (${details.sku}) from ${details.fromBranchName} to ${details.toBranchName}`,
      details: {
        type: "stock_transfer",
        transferId,
        ...details,
      },
      ...metadata,
    });
  },

  async reportExported(userId: string, reportType: string) {
    await createAuditLog({
      userId,
      action: AuditAction.EXPORT,
      entity: AuditEntity.SYSTEM,
      description: `Exported ${reportType} report`,
      details: { reportType },
    });
  },

  async login(userId: string) {
    await createAuditLog({
      userId,
      action: AuditAction.LOGIN,
      entity: AuditEntity.SYSTEM,
      description: `User logged in`,
    });
  },

  async logout(userId: string) {
    await createAuditLog({
      userId,
      action: AuditAction.LOGOUT,
      entity: AuditEntity.SYSTEM,
      description: `User logged out`,
    });
  },

  async customerCreated(
    userId: string,
    customerId: string,
    customerName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.CREATE,
      entity: AuditEntity.CUSTOMER,
      entityId: customerId,
      description: `Created customer: ${customerName}`,
      details: { customerId, customerName },
      ...metadata,
    });
  },

  async customerUpdated(
    userId: string,
    customerId: string,
    customerName: string,
    changes?: Record<string, any>,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.UPDATE,
      entity: AuditEntity.CUSTOMER,
      entityId: customerId,
      description: `Updated customer: ${customerName}`,
      details: { customerId, customerName, changes },
      ...metadata,
    });
  },

  async customerDeleted(
    userId: string,
    customerId: string,
    customerName: string,
    metadata?: AuditMetadata
  ) {
    await createAuditLog({
      userId,
      action: AuditAction.DELETE,
      entity: AuditEntity.CUSTOMER,
      entityId: customerId,
      description: `Deleted customer: ${customerName}`,
      details: { customerId, customerName },
      ...metadata,
    });
  },

  async expenseCreated(
    userId: string,
    expenseId: string,
    amount: number,
    category: string,
    metadata?: AuditMetadata
  ) {
    const formattedAmount = await formatAmountForUser(userId, amount);
    await createAuditLog({
      userId,
      action: AuditAction.CREATE,
      entity: AuditEntity.EXPENSE,
      entityId: expenseId,
      description: `Recorded expense: ${category} (${formattedAmount})`,
      details: { expenseId, amount, category },
      ...metadata,
    });
  },

  async expenseUpdated(
    userId: string,
    expenseId: string,
    amount: number,
    category: string,
    changes?: Record<string, unknown>,
    metadata?: AuditMetadata
  ) {
    const formattedAmount = await formatAmountForUser(userId, amount);
    await createAuditLog({
      userId,
      action: AuditAction.UPDATE,
      entity: AuditEntity.EXPENSE,
      entityId: expenseId,
      description: `Updated expense: ${category} (${formattedAmount})`,
      details: { expenseId, amount, category, changes },
      ...metadata,
    });
  },

  async expenseDeleted(
    userId: string,
    expenseId: string,
    amount: number,
    category: string,
    metadata?: AuditMetadata
  ) {
    const formattedAmount = await formatAmountForUser(userId, amount);
    await createAuditLog({
      userId,
      action: AuditAction.DELETE,
      entity: AuditEntity.EXPENSE,
      entityId: expenseId,
      description: `Deleted expense: ${category} (${formattedAmount})`,
      details: { expenseId, amount, category },
      ...metadata,
    });
  },
};

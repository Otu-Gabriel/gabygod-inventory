import {
  Permission,
  Role,
  SubscriptionStatus,
  UserKind,
} from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { getOrganizationLimits } from "@/lib/entitlements";
import { prisma } from "@/lib/prisma";
import type { AppNotification } from "./types";

const MS_DAY = 24 * 60 * 60 * 1000;

function isoNow() {
  return new Date().toISOString();
}

function daysUntil(date: Date): number {
  return Math.ceil((date.getTime() - Date.now()) / MS_DAY);
}

export async function buildTenantNotifications(input: {
  user: {
    role: Role;
    permissions: Permission[];
    emailVerified: boolean;
  };
  organizationId: string;
  /** Active branch for inventory / installment branch-scoped alerts. */
  branchId?: string | null;
}): Promise<AppNotification[]> {
  const { user, organizationId, branchId } = input;
  const notifications: AppNotification[] = [];
  const now = new Date();

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      subscriptionStatus: true,
      trialEndsAt: true,
      status: true,
    },
  });

  if (!org) return notifications;

  if (!user.emailVerified) {
    notifications.push({
      id: "account:email-unverified",
      title: "Verify your email",
      message:
        "Confirm your email address to secure your account and avoid sign-in interruptions.",
      href: "/verify-email",
      severity: "warning",
      category: "Account",
      dismissible: false,
      at: isoNow(),
    });
  }

  const isAdmin = user.role === Role.ADMIN;

  if (isAdmin) {
    if (org.subscriptionStatus === SubscriptionStatus.PENDING_PAYMENT) {
      notifications.push({
        id: "subscription:pending-payment",
        title: "Payment required",
        message: "Complete your subscription payment to unlock full access.",
        href: "/billing",
        severity: "critical",
        category: "Billing",
        dismissible: false,
        at: isoNow(),
      });
    } else if (
      org.subscriptionStatus === SubscriptionStatus.EXPIRED ||
      org.subscriptionStatus === SubscriptionStatus.CANCELLED ||
      org.subscriptionStatus === SubscriptionStatus.PAST_DUE
    ) {
      notifications.push({
        id: "subscription:expired",
        title: "Subscription inactive",
        message: "Renew your subscription to continue using the system.",
        href: "/billing",
        severity: "critical",
        category: "Billing",
        dismissible: false,
        at: isoNow(),
      });
    } else if (org.subscriptionStatus === SubscriptionStatus.TRIALING) {
      if (org.trialEndsAt && org.trialEndsAt < now) {
        notifications.push({
          id: "subscription:trial-expired",
          title: "Trial ended",
          message: "Your free trial has ended. Subscribe to keep your data and access.",
          href: "/billing",
          severity: "critical",
          category: "Billing",
          dismissible: false,
          at: isoNow(),
        });
      } else if (org.trialEndsAt) {
        const daysLeft = daysUntil(org.trialEndsAt);
        if (daysLeft <= 7) {
          notifications.push({
            id: "subscription:trial-ending",
            title: "Trial ending soon",
            message:
              daysLeft <= 0
                ? "Your trial ends today. Subscribe to avoid interruption."
                : `Your trial ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"}.`,
            href: "/settings",
            severity: daysLeft <= 3 ? "warning" : "info",
            category: "Billing",
            dismissible: true,
            at: isoNow(),
          });
        }
      }
    }
  }

  if (
    hasPermission(user.permissions, Permission.VIEW_DASHBOARD) ||
    hasPermission(user.permissions, Permission.VIEW_INVENTORY)
  ) {
    const lowStockResult = branchId
      ? await prisma.$queryRaw<Array<{ count: bigint }>>`
          SELECT COUNT(*)::bigint AS count
          FROM "BranchProduct" bp
          INNER JOIN "Product" p ON p.id = bp."productId"
          WHERE p."organizationId" = ${organizationId}
            AND bp."branchId" = ${branchId}
            AND bp.stock <= bp."minStock"
        `
      : await prisma.$queryRaw<Array<{ count: bigint }>>`
          SELECT COUNT(*)::bigint AS count
          FROM "Product" p
          WHERE p."organizationId" = ${organizationId} AND p.stock <= p."minStock"
        `;
    const lowStock = Number(lowStockResult[0]?.count ?? 0);

    if (lowStock > 0) {
      notifications.push({
        id: "inventory:low-stock",
        title: "Low stock alert",
        message: `${lowStock} product${lowStock === 1 ? "" : "s"} at or below minimum stock level${branchId ? " at your active branch" : ""}.`,
        href: "/inventory",
        severity: lowStock >= 5 ? "warning" : "info",
        category: "Inventory",
        dismissible: true,
        at: isoNow(),
      });
    }
  }

  if (hasPermission(user.permissions, Permission.VIEW_INSTALLMENTS)) {
    const saleBranchFilter =
      branchId != null && branchId !== ""
        ? { organizationId, branchId }
        : { organizationId };
    const [overdueCount, dueSoonCount] = await Promise.all([
      prisma.installmentPayment.count({
        where: {
          status: { in: ["overdue", "pending"] },
          dueDate: { lt: now },
          installmentPlan: {
            status: "active",
            sale: saleBranchFilter,
          },
        },
      }),
      prisma.installmentPayment.count({
        where: {
          status: "pending",
          dueDate: { gte: now, lte: new Date(now.getTime() + 7 * MS_DAY) },
          installmentPlan: {
            status: "active",
            sale: saleBranchFilter,
          },
        },
      }),
    ]);

    if (overdueCount > 0) {
      notifications.push({
        id: "installments:overdue",
        title: "Overdue installment payments",
        message: `${overdueCount} payment${overdueCount === 1 ? "" : "s"} past due. Follow up with customers.`,
        href: "/installments",
        severity: "critical",
        category: "Installments",
        dismissible: true,
        at: isoNow(),
      });
    }

    if (dueSoonCount > 0) {
      notifications.push({
        id: "installments:due-soon",
        title: "Installments due this week",
        message: `${dueSoonCount} payment${dueSoonCount === 1 ? "" : "s"} due within the next 7 days.`,
        href: "/installments",
        severity: "info",
        category: "Installments",
        dismissible: true,
        at: isoNow(),
      });
    }
  }

  if (isAdmin) {
    const limits = await getOrganizationLimits(organizationId);
    const [usersCount, productsCount, employeesCount] = await Promise.all([
      limits.maxUsers != null
        ? prisma.user.count({
            where: { organizationId, userKind: UserKind.TENANT_USER },
          })
        : Promise.resolve(null),
      limits.maxProducts != null
        ? prisma.product.count({ where: { organizationId } })
        : Promise.resolve(null),
      limits.maxEmployees != null
        ? prisma.employee.count({ where: { organizationId } })
        : Promise.resolve(null),
    ]);

    const limitMeta = [
      {
        key: "users",
        label: "Users",
        href: "/users",
        current: usersCount,
        max: limits.maxUsers,
      },
      {
        key: "products",
        label: "Products",
        href: "/inventory",
        current: productsCount,
        max: limits.maxProducts,
      },
      {
        key: "employees",
        label: "Employees",
        href: "/employees",
        current: employeesCount,
        max: limits.maxEmployees,
      },
    ] as const;

    for (const meta of limitMeta) {
      if (meta.max == null || meta.current == null) continue;
      const allowed = meta.current < meta.max;

      if (!allowed) {
        notifications.push({
          id: `limits:${meta.key}:reached`,
          title: `${meta.label} limit reached`,
          message: `You have reached your plan limit of ${meta.max} ${meta.label.toLowerCase()}. Upgrade to add more.`,
          href: "/settings",
          severity: "warning",
          category: "Plan limits",
          dismissible: true,
          at: isoNow(),
        });
        continue;
      }

      const ratio = meta.current / meta.max;
      if (ratio >= 0.8) {
        notifications.push({
          id: `limits:${meta.key}:warning`,
          title: `${meta.label} limit approaching`,
          message: `${meta.current} of ${meta.max} ${meta.label.toLowerCase()} used (${Math.round(ratio * 100)}%).`,
          href: meta.href,
          severity: "info",
          category: "Plan limits",
          dismissible: true,
          at: isoNow(),
        });
      }
    }
  }

  const severityOrder = { critical: 0, warning: 1, info: 2 };
  notifications.sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity]
  );

  return notifications;
}

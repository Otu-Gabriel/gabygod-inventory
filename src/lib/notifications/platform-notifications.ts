import { OrganizationStatus, SubscriptionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AppNotification } from "./types";

const MS_DAY = 24 * 60 * 60 * 1000;

function isoNow() {
  return new Date().toISOString();
}

export async function buildPlatformNotifications(): Promise<AppNotification[]> {
  const notifications: AppNotification[] = [];
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * MS_DAY);
  const trialWindow = new Date(now.getTime() + 7 * MS_DAY);

  const [
    newTenantsWeek,
    pendingPayment,
    trialExpired,
    trialEndingSoon,
    suspended,
    recentTenants,
  ] = await Promise.all([
    prisma.organization.count({
      where: { createdAt: { gte: weekAgo } },
    }),
    prisma.organization.count({
      where: { subscriptionStatus: SubscriptionStatus.PENDING_PAYMENT },
    }),
    prisma.organization.count({
      where: {
        subscriptionStatus: SubscriptionStatus.TRIALING,
        trialEndsAt: { lt: now },
      },
    }),
    prisma.organization.count({
      where: {
        subscriptionStatus: SubscriptionStatus.TRIALING,
        trialEndsAt: { gte: now, lte: trialWindow },
      },
    }),
    prisma.organization.count({
      where: { status: OrganizationStatus.SUSPENDED },
    }),
    prisma.organization.findMany({
      where: { createdAt: { gte: new Date(now.getTime() - 2 * MS_DAY) } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, name: true, createdAt: true },
    }),
  ]);

  if (pendingPayment > 0) {
    notifications.push({
      id: "platform:pending-payment",
      title: "Tenants awaiting payment",
      message: `${pendingPayment} organization${pendingPayment === 1 ? "" : "s"} with pending subscription payment.`,
      href: "/platform/tenants",
      severity: "critical",
      category: "Billing",
      dismissible: true,
      at: isoNow(),
    });
  }

  if (trialExpired > 0) {
    notifications.push({
      id: "platform:trial-expired",
      title: "Expired trials",
      message: `${trialExpired} tenant${trialExpired === 1 ? "" : "s"} past trial end date without subscribing.`,
      href: "/platform/tenants",
      severity: "critical",
      category: "Trials",
      dismissible: true,
      at: isoNow(),
    });
  }

  if (trialEndingSoon > 0) {
    notifications.push({
      id: "platform:trial-ending",
      title: "Trials ending soon",
      message: `${trialEndingSoon} tenant${trialEndingSoon === 1 ? "" : "s"} with trials ending within 7 days.`,
      href: "/platform/tenants",
      severity: "warning",
      category: "Trials",
      dismissible: true,
      at: isoNow(),
    });
  }

  if (newTenantsWeek > 0) {
    notifications.push({
      id: "platform:new-tenants-week",
      title: "New registrations",
      message: `${newTenantsWeek} new tenant${newTenantsWeek === 1 ? "" : "s"} registered in the last 7 days.`,
      href: "/platform/tenants",
      severity: "info",
      category: "Tenants",
      dismissible: true,
      at: isoNow(),
    });
  }

  for (const tenant of recentTenants) {
    notifications.push({
      id: `platform:new-tenant:${tenant.id}`,
      title: "New tenant signup",
      message: `${tenant.name} just registered on the platform.`,
      href: "/platform/tenants",
      severity: "info",
      category: "Tenants",
      dismissible: true,
      at: tenant.createdAt.toISOString(),
    });
  }

  if (suspended > 0) {
    notifications.push({
      id: "platform:suspended-tenants",
      title: "Suspended tenants",
      message: `${suspended} organization${suspended === 1 ? "" : "s"} currently suspended.`,
      href: "/platform/tenants",
      severity: "warning",
      category: "Tenants",
      dismissible: true,
      at: isoNow(),
    });
  }

  const severityOrder = { critical: 0, warning: 1, info: 2 };
  notifications.sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity]
  );

  return notifications;
}

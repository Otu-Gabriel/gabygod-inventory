import { Role, UserKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  buildPlatformTenantSummary,
  mergeLastActiveAt,
  type PlatformTenantSummary,
} from "@/lib/platform-tenant-summary";

export async function fetchPlatformTenantSummaries(
  search: string
): Promise<PlatformTenantSummary[]> {
  const trimmed = search.trim();

  const organizations = await prisma.organization.findMany({
    where: trimmed
      ? {
          OR: [
            { name: { contains: trimmed, mode: "insensitive" } },
            { slug: { contains: trimmed, mode: "insensitive" } },
            {
              users: {
                some: {
                  role: Role.ADMIN,
                  userKind: UserKind.TENANT_USER,
                  OR: [
                    { email: { contains: trimmed, mode: "insensitive" } },
                    { name: { contains: trimmed, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    include: {
      plan: {
        select: {
          id: true,
          name: true,
          amount: true,
          currency: true,
          interval: true,
        },
      },
      _count: { select: { users: true, products: true, sales: true } },
    },
  });

  if (organizations.length === 0) {
    return [];
  }

  const orgIds = organizations.map((org) => org.id);

  const [adminUsers, auditActivity, saleActivity, paymentActivity] =
    await Promise.all([
      prisma.user.findMany({
        where: {
          organizationId: { in: orgIds },
          role: Role.ADMIN,
          userKind: UserKind.TENANT_USER,
        },
        orderBy: { createdAt: "asc" },
        select: {
          organizationId: true,
          name: true,
          email: true,
          emailVerifiedAt: true,
          createdAt: true,
        },
      }),
      prisma.auditLog.groupBy({
        by: ["organizationId"],
        where: { organizationId: { in: orgIds } },
        _max: { createdAt: true },
      }),
      prisma.sale.groupBy({
        by: ["organizationId"],
        where: { organizationId: { in: orgIds } },
        _max: { saleDate: true, updatedAt: true },
      }),
      prisma.subscriptionPayment.groupBy({
        by: ["organizationId"],
        where: { organizationId: { in: orgIds }, status: "success" },
        _max: { paidAt: true },
      }),
    ]);

  const ownerByOrg = new Map<
    string,
    {
      name: string;
      email: string;
      emailVerified: boolean;
    }
  >();

  for (const user of adminUsers) {
    if (!user.organizationId || ownerByOrg.has(user.organizationId)) continue;
    ownerByOrg.set(user.organizationId, {
      name: user.name,
      email: user.email,
      emailVerified: Boolean(user.emailVerifiedAt),
    });
  }

  const auditByOrg = new Map(
    auditActivity.map((row) => [row.organizationId, row._max.createdAt])
  );
  const saleByOrg = new Map(
    saleActivity.map((row) => [
      row.organizationId,
      mergeLastActiveAt(row._max.saleDate, row._max.updatedAt),
    ])
  );
  const paymentByOrg = new Map(
    paymentActivity.map((row) => [row.organizationId, row._max.paidAt])
  );

  return organizations.map((org) =>
    buildPlatformTenantSummary({
      id: org.id,
      name: org.name,
      slug: org.slug,
      status: org.status,
      subscriptionStatus: org.subscriptionStatus,
      onboardingModeAtSignup: org.onboardingModeAtSignup,
      trialEndsAt: org.trialEndsAt,
      subscriptionEndsAt: org.subscriptionEndsAt,
      createdAt: org.createdAt,
      updatedAt: org.updatedAt,
      plan: org.plan,
      _count: org._count,
      owner: ownerByOrg.get(org.id) ?? null,
      lastPaidAt: paymentByOrg.get(org.id) ?? null,
      lastActiveAt: mergeLastActiveAt(
        auditByOrg.get(org.id),
        saleByOrg.get(org.id),
        org.updatedAt
      ),
    })
  );
}

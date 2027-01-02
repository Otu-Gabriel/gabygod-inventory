import {
  PrismaClient,
  Permission,
  PlatformPermission,
  RegistrationMode,
  Role,
  SubscriptionStatus,
  UserKind,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { SYSTEM_NAME } from "../src/lib/branding";
import { ensureOrganizationBranches } from "../src/lib/branch-bootstrap";
import { limitsFromPlatformFreeTier } from "../src/lib/organization-limits";

const prisma = new PrismaClient();

function allPermissionsFromSchema(): Permission[] {
  return Object.values(Permission).filter(
    (value): value is Permission => typeof value === "string"
  );
}

function allPlatformPermissions(): PlatformPermission[] {
  return Object.values(PlatformPermission).filter(
    (value): value is PlatformPermission => typeof value === "string"
  );
}

async function migrateLegacyData(defaultOrgId: string) {
  const tables = [
    { name: "Product", field: "organizationId" },
    { name: "Customer", field: "organizationId" },
    { name: "Sale", field: "organizationId" },
    { name: "Employee", field: "organizationId" },
    { name: "Category", field: "organizationId" },
    { name: "Brand", field: "organizationId" },
    { name: "AuditLog", field: "organizationId" },
  ] as const;

  for (const table of tables) {
    try {
      await prisma.$executeRawUnsafe(
        `UPDATE "${table.name}" SET "${table.field}" = $1 WHERE "${table.field}" IS NULL`,
        defaultOrgId
      );
    } catch {
      // Table or column may not exist yet during first push
    }
  }

  try {
    await prisma.$executeRawUnsafe(
      `UPDATE "User" SET "organizationId" = $1, "userKind" = 'TENANT_USER' WHERE "organizationId" IS NULL AND email != 'platform@gabygod.com'`,
      defaultOrgId
    );
  } catch {
    // ignore
  }

  try {
    const legacySettings = await prisma.$queryRaw<
      Array<Record<string, unknown>>
    >`SELECT * FROM "system_settings" WHERE id = 'system' LIMIT 1`;

    if (legacySettings.length > 0) {
      const s = legacySettings[0];
      await prisma.organizationSettings.upsert({
        where: { organizationId: defaultOrgId },
        create: {
          organizationId: defaultOrgId,
          companyName: String(s.companyName ?? "My Business"),
          logoUrl: (s.logoUrl as string) ?? null,
          faviconUrl: (s.faviconUrl as string) ?? null,
          businessAddress: (s.businessAddress as string) ?? null,
          businessPhone: (s.businessPhone as string) ?? null,
          currency: String(s.currency ?? "GHS"),
          dateFormat: String(s.dateFormat ?? "MM/DD/YYYY"),
          timeFormat: String(s.timeFormat ?? "12h"),
          language: String(s.language ?? "en"),
          uiFontScale: Number(s.uiFontScale ?? 90),
        },
        update: {},
      });
    }
  } catch {
    // legacy table may not exist
  }
}

async function main() {
  console.log("Seeding database...");

  const allPermissions = allPermissionsFromSchema();
  const allPlatformPerms = allPlatformPermissions();

  await prisma.platformSettings.upsert({
    where: { id: "platform" },
    create: {
      id: "platform",
      allowFreeTierRegistration: true,
      allowPayBeforeAccessRegistration: true,
      platformName: SYSTEM_NAME,
    },
    update: {
      allowFreeTierRegistration: true,
      allowPayBeforeAccessRegistration: true,
      platformName: SYSTEM_NAME,
    },
  });

  const defaultPlan = await prisma.plan.upsert({
    where: { id: "default-monthly-plan" },
    create: {
      id: "default-monthly-plan",
      name: "Standard Monthly",
      description: "Full access subscription",
      amount: 1500000,
      currency: "GHS",
      interval: "MONTHLY",
      isDefault: true,
      isActive: true,
      maxUsers: null,
      maxProducts: null,
      maxEmployees: null,
      allowExports: true,
      allowReports: true,
      allowInstallments: true,
      allowAuditLogs: true,
    },
    update: { isDefault: true, isActive: true },
  });

  const platformSettings = await prisma.platformSettings.findUniqueOrThrow({
    where: { id: "platform" },
  });

  const freeLimits = limitsFromPlatformFreeTier(platformSettings);

  let defaultOrg = await prisma.organization.findUnique({
    where: { slug: "default-organization" },
  });

  if (!defaultOrg) {
    defaultOrg = await prisma.organization.create({
      data: {
        name: "Default Organization",
        slug: "default-organization",
        onboardingModeAtSignup: RegistrationMode.FREE_TIER,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        planId: defaultPlan.id,
        limits: freeLimits as object,
      },
    });

    await prisma.organizationSettings.create({
      data: {
        organizationId: defaultOrg.id,
        companyName: "Default Organization",
        currency: "GHS",
      },
    });
  }

  await migrateLegacyData(defaultOrg.id);
  await ensureOrganizationBranches(defaultOrg.id);

  const hashedPassword = await bcrypt.hash("admin123", 10);
  const platformPassword = await bcrypt.hash("platform123", 10);

  const tenantAdmin = await prisma.user.upsert({
    where: { email: "admin@example.com" },
    update: {
      permissions: allPermissions,
      role: Role.ADMIN,
      userKind: UserKind.TENANT_USER,
      organizationId: defaultOrg.id,
      emailVerifiedAt: new Date(),
    },
    create: {
      email: "admin@example.com",
      password: hashedPassword,
      name: "Admin User",
      role: Role.ADMIN,
      userKind: UserKind.TENANT_USER,
      organizationId: defaultOrg.id,
      permissions: allPermissions,
      emailVerifiedAt: new Date(),
    },
  });

  const platformAdmin = await prisma.user.upsert({
    where: { email: "platform@gabygod.com" },
    update: {
      userKind: UserKind.PLATFORM_ADMIN,
      platformPermissions: allPlatformPerms,
      organizationId: null,
      permissions: [],
      emailVerifiedAt: new Date(),
    },
    create: {
      email: "platform@gabygod.com",
      password: platformPassword,
      name: "Platform Admin",
      role: Role.ADMIN,
      userKind: UserKind.PLATFORM_ADMIN,
      platformPermissions: allPlatformPerms,
      organizationId: null,
      permissions: [],
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.user.updateMany({
    where: {
      OR: [{ role: Role.ADMIN }, { permissions: { has: Permission.FULL_ACCESS } }],
      userKind: UserKind.TENANT_USER,
    },
    data: { permissions: allPermissions },
  });

  // Existing accounts created before email verification are treated as verified.
  await prisma.user.updateMany({
    where: { emailVerifiedAt: null },
    data: { emailVerifiedAt: new Date() },
  });

  console.log("Tenant admin:", tenantAdmin.email, "(password: admin123)");
  console.log("Platform admin:", platformAdmin.email, "(password: platform123)");
  console.log("Default organization:", defaultOrg.slug);
  console.log("Seeding completed!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

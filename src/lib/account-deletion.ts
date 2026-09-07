import bcrypt from "bcryptjs";
import crypto from "crypto";
import {
  Role,
  SubscriptionStatus,
  UserKind,
  type User,
} from "@prisma/client";
import { prisma } from "./prisma";
import {
  deleteOrganizationById,
  OrganizationDeleteError,
} from "./organization-delete";

export class AccountDeletionError extends Error {
  constructor(
    message: string,
    public status: number = 400,
    public code?: string
  ) {
    super(message);
    this.name = "AccountDeletionError";
  }
}

export type AccountDeletionEligibility = {
  canDeleteAccount: boolean;
  canCloseOrganization: boolean;
  deleteAccountBlockReason: string | null;
  closeOrganizationBlockReason: string | null;
  organizationName: string | null;
  isOrganizationAdmin: boolean;
  memberCount: number;
  adminCount: number;
};

export type PlatformAccountDeletionEligibility = {
  canDeleteAccount: boolean;
  deleteAccountBlockReason: string | null;
  platformAdminCount: number;
};

const DELETE_CONFIRMATION = "DELETE";

export function assertDeleteConfirmation(value: unknown): void {
  if (value !== DELETE_CONFIRMATION) {
    throw new AccountDeletionError(
      `Type ${DELETE_CONFIRMATION} to confirm this action`,
      400,
      "INVALID_CONFIRMATION"
    );
  }
}

export async function verifyUserPassword(
  userId: string,
  password: string
): Promise<User> {
  if (!password?.trim()) {
    throw new AccountDeletionError("Password is required", 400);
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AccountDeletionError("User not found", 404);
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    throw new AccountDeletionError("Password is incorrect", 400, "INVALID_PASSWORD");
  }

  return user;
}

function retiredEmail(userId: string, scope: "tenant" | "platform") {
  return `deleted.${userId}.${scope}@account.removed`;
}

async function unusablePasswordHash() {
  return bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12);
}

export async function getTenantAccountDeletionEligibility(
  userId: string,
  organizationId: string,
  userRole: Role
): Promise<AccountDeletionEligibility> {
  const [organization, memberCount, adminCount] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { name: true, slug: true },
    }),
    prisma.user.count({
      where: { organizationId, userKind: UserKind.TENANT_USER },
    }),
    prisma.user.count({
      where: {
        organizationId,
        userKind: UserKind.TENANT_USER,
        role: Role.ADMIN,
      },
    }),
  ]);

  const isOrganizationAdmin = userRole === Role.ADMIN;
  let deleteAccountBlockReason: string | null = null;
  let closeOrganizationBlockReason: string | null = null;

  if (memberCount <= 1) {
    deleteAccountBlockReason =
      "You are the only member of this organization. Close the organization instead of deleting your personal account.";
  } else if (isOrganizationAdmin && adminCount <= 1) {
    deleteAccountBlockReason =
      "You are the only administrator. Transfer the admin role to another user, or close the organization.";
  }

  if (!isOrganizationAdmin) {
    closeOrganizationBlockReason =
      "Only an organization administrator can close the organization.";
  } else if (organization?.slug === "default-organization") {
    closeOrganizationBlockReason =
      "This organization is protected and cannot be closed from settings.";
  }

  return {
    canDeleteAccount: deleteAccountBlockReason == null,
    canCloseOrganization:
      isOrganizationAdmin && closeOrganizationBlockReason == null,
    deleteAccountBlockReason,
    closeOrganizationBlockReason,
    organizationName: organization?.name ?? null,
    isOrganizationAdmin,
    memberCount,
    adminCount,
  };
}

export async function getPlatformAccountDeletionEligibility(): Promise<PlatformAccountDeletionEligibility> {
  const platformAdminCount = await prisma.user.count({
    where: { userKind: UserKind.PLATFORM_ADMIN },
  });

  const deleteAccountBlockReason =
    platformAdminCount <= 1
      ? "You are the last platform administrator. Create another platform admin before deleting your account."
      : null;

  return {
    canDeleteAccount: deleteAccountBlockReason == null,
    deleteAccountBlockReason,
    platformAdminCount,
  };
}

/**
 * Retire a tenant user: revoke login, anonymize profile, detach from org.
 * Business records (sales, audit logs, snapshots) keep a historical reference.
 */
export async function retireTenantUserAccount(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, userKind: true, organizationId: true },
  });

  if (!user || user.userKind !== UserKind.TENANT_USER || !user.organizationId) {
    throw new AccountDeletionError("Tenant user not found", 404);
  }

  const password = await unusablePasswordHash();

  await prisma.$transaction(async (tx) => {
    await tx.notificationDismissal.deleteMany({ where: { userId } });

    await tx.organizationSettings.updateMany({
      where: { updatedById: userId },
      data: { updatedById: null },
    });

    await tx.employee.updateMany({
      where: { createdById: userId },
      data: { createdById: null },
    });

    await tx.employee.updateMany({
      where: { updatedById: userId },
      data: { updatedById: null },
    });

    await tx.user.update({
      where: { id: userId },
      data: {
        email: retiredEmail(userId, "tenant"),
        name: "Deleted account",
        password,
        permissions: [],
        role: Role.EMPLOYEE,
        organizationId: null,
        pendingEmail: null,
        emailVerificationToken: null,
        emailVerificationExpires: null,
        passwordResetToken: null,
        passwordResetExpires: null,
        emailVerifiedAt: null,
      },
    });
  });
}

export async function deleteTenantUserAccount(
  userId: string,
  organizationId: string,
  userRole: Role
): Promise<void> {
  const eligibility = await getTenantAccountDeletionEligibility(
    userId,
    organizationId,
    userRole
  );

  if (!eligibility.canDeleteAccount) {
    throw new AccountDeletionError(
      eligibility.deleteAccountBlockReason ?? "Account cannot be deleted",
      400,
      "DELETE_BLOCKED"
    );
  }

  await retireTenantUserAccount(userId);
}

export async function closeTenantOrganization(
  organizationId: string,
  userId: string,
  userRole: Role,
  confirmationName: string
): Promise<{ organizationName: string }> {
  const eligibility = await getTenantAccountDeletionEligibility(
    userId,
    organizationId,
    userRole
  );

  if (!eligibility.canCloseOrganization) {
    throw new AccountDeletionError(
      eligibility.closeOrganizationBlockReason ??
        "Organization cannot be closed",
      400,
      "CLOSE_BLOCKED"
    );
  }

  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { name: true },
  });

  if (!organization) {
    throw new AccountDeletionError("Organization not found", 404);
  }

  const expected = organization.name.trim();
  if (confirmationName.trim() !== expected) {
    throw new AccountDeletionError(
      "Organization name does not match",
      400,
      "INVALID_ORG_CONFIRMATION"
    );
  }

  await prisma.organization.update({
    where: { id: organizationId },
    data: { subscriptionStatus: SubscriptionStatus.CANCELLED },
  });

  try {
    await deleteOrganizationById(organizationId);
  } catch (error) {
    if (error instanceof OrganizationDeleteError) {
      throw new AccountDeletionError(error.message, error.status, "ORG_DELETE_FAILED");
    }
    throw error;
  }

  return { organizationName: organization.name };
}

export async function deletePlatformAdminAccount(userId: string): Promise<void> {
  const eligibility = await getPlatformAccountDeletionEligibility();
  if (!eligibility.canDeleteAccount) {
    throw new AccountDeletionError(
      eligibility.deleteAccountBlockReason ?? "Account cannot be deleted",
      400,
      "DELETE_BLOCKED"
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, userKind: true },
  });

  if (!user || user.userKind !== UserKind.PLATFORM_ADMIN) {
    throw new AccountDeletionError("Platform admin not found", 404);
  }

  const password = await unusablePasswordHash();

  await prisma.$transaction(async (tx) => {
    await tx.notificationDismissal.deleteMany({ where: { userId } });
    await tx.auditLog.deleteMany({ where: { userId } });

    await tx.user.update({
      where: { id: userId },
      data: {
        email: retiredEmail(userId, "platform"),
        name: "Deleted platform admin",
        password,
        permissions: [],
        platformPermissions: [],
        userKind: UserKind.TENANT_USER,
        organizationId: null,
        pendingEmail: null,
        emailVerificationToken: null,
        emailVerificationExpires: null,
        passwordResetToken: null,
        passwordResetExpires: null,
      },
    });
  });
}

export { DELETE_CONFIRMATION };

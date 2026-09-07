import { Permission, PlatformPermission, Role, SubscriptionStatus, UserKind } from "@prisma/client";
import "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      role: Role;
      permissions: Permission[];
      userKind: UserKind;
      platformPermissions: PlatformPermission[];
      organizationId: string | null;
      organizationName: string | null;
      subscriptionStatus: SubscriptionStatus | null;
      trialEndsAt: Date | null;
      subscriptionEndsAt: Date | null;
      emailVerified: boolean;
    };
  }

  interface User {
    id: string;
    email: string;
    name: string;
    role: Role;
    permissions: Permission[];
    userKind: UserKind;
    platformPermissions: PlatformPermission[];
    organizationId: string | null;
    organizationName?: string | null;
    organizationSlug?: string | null;
    subscriptionStatus?: SubscriptionStatus | null;
    trialEndsAt?: Date | null;
    subscriptionEndsAt?: Date | null;
    emailVerified?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: Role;
    permissions: Permission[];
    userKind: UserKind;
    platformPermissions: PlatformPermission[];
    organizationId: string | null;
    organizationName: string | null;
    subscriptionStatus: SubscriptionStatus | null;
    trialEndsAt: Date | null;
    subscriptionEndsAt: Date | null;
    emailVerified: boolean;
  }
}

import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "./prisma";
import {
  OrganizationStatus,
  Permission,
  PlatformPermission,
  Role,
  SubscriptionStatus,
  UserKind,
} from "@prisma/client";
import bcrypt from "bcryptjs";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const user = await prisma.user.findUnique({
          where: { email: credentials.email.toLowerCase().trim() },
          include: {
            organization: {
              select: {
                id: true,
                status: true,
                subscriptionStatus: true,
                name: true,
                slug: true,
              },
            },
          },
        });

        if (!user) {
          return null;
        }

        const isPasswordValid = await bcrypt.compare(
          credentials.password,
          user.password
        );

        if (!isPasswordValid) {
          return null;
        }

        if (user.userKind === UserKind.TENANT_USER) {
          if (!user.organization) {
            return null;
          }
          if (user.organization.status === OrganizationStatus.SUSPENDED) {
            throw new Error("Your organization has been suspended");
          }
          // Allow login for pending payment — dashboard will redirect to billing
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          permissions: user.permissions,
          userKind: user.userKind,
          platformPermissions: user.platformPermissions,
          organizationId: user.organizationId,
          organizationName: user.organization?.name ?? null,
          organizationSlug: user.organization?.slug ?? null,
          subscriptionStatus: user.organization?.subscriptionStatus ?? null,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.permissions = user.permissions;
        token.userKind = user.userKind;
        token.platformPermissions = user.platformPermissions;
        token.organizationId = user.organizationId ?? null;
        token.organizationName = user.organizationName ?? null;
        token.subscriptionStatus = user.subscriptionStatus ?? null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
        session.user.permissions = token.permissions as Permission[];
        session.user.userKind = token.userKind as UserKind;
        session.user.platformPermissions =
          (token.platformPermissions as PlatformPermission[]) ?? [];
        session.user.organizationId = (token.organizationId as string) ?? null;
        session.user.organizationName =
          (token.organizationName as string) ?? null;
        session.user.subscriptionStatus =
          (token.subscriptionStatus as SubscriptionStatus) ?? null;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  secret: process.env.NEXTAUTH_SECRET,
};

export function hasPermission(
  userPermissions: Permission[],
  requiredPermission: Permission
): boolean {
  return (
    userPermissions.includes(Permission.FULL_ACCESS) ||
    userPermissions.includes(requiredPermission)
  );
}

export function hasAnyPermission(
  userPermissions: Permission[],
  requiredPermissions: Permission[]
): boolean {
  if (userPermissions.includes(Permission.FULL_ACCESS)) {
    return true;
  }
  return requiredPermissions.some((perm) => userPermissions.includes(perm));
}

export function hasPlatformPermission(
  perms: PlatformPermission[],
  required: PlatformPermission
): boolean {
  return (
    perms.includes(PlatformPermission.FULL_PLATFORM_ACCESS) ||
    perms.includes(required)
  );
}

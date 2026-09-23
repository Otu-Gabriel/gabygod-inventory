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
import {
  isEmailVerified,
  EMAIL_NOT_VERIFIED_ERROR,
} from "./email-verification-shared";

export { EMAIL_NOT_VERIFIED_ERROR };
export {
  hasPermission,
  hasAnyPermission,
  hasPlatformPermission,
  canViewEmployeeCompensation,
} from "./permissions";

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
                trialEndsAt: true,
                subscriptionEndsAt: true,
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

          if (!isEmailVerified(user)) {
            throw new Error(EMAIL_NOT_VERIFIED_ERROR);
          }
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
          trialEndsAt: user.organization?.trialEndsAt ?? null,
          subscriptionEndsAt: user.organization?.subscriptionEndsAt ?? null,
          emailVerified: isEmailVerified(user),
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.permissions = user.permissions;
        token.userKind = user.userKind;
        token.platformPermissions = user.platformPermissions;
        token.organizationId = user.organizationId ?? null;
        token.organizationName = user.organizationName ?? null;
        token.subscriptionStatus = user.subscriptionStatus ?? null;
        token.trialEndsAt =
          user.trialEndsAt instanceof Date
            ? user.trialEndsAt.toISOString()
            : user.trialEndsAt ?? null;
        token.subscriptionEndsAt =
          user.subscriptionEndsAt instanceof Date
            ? user.subscriptionEndsAt.toISOString()
            : user.subscriptionEndsAt ?? null;
        token.emailVerified = Boolean(user.emailVerified);
      }

      if (token.id && (trigger === "update" || !user)) {
        const fresh = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: {
            role: true,
            permissions: true,
            platformPermissions: true,
            emailVerifiedAt: true,
            organizationId: true,
            userKind: true,
            organization: {
              select: {
                subscriptionStatus: true,
                subscriptionEndsAt: true,
                trialEndsAt: true,
                name: true,
              },
            },
          },
        });
        if (fresh) {
          token.role = fresh.role;
          token.permissions = fresh.permissions;
          token.platformPermissions = fresh.platformPermissions;
          token.userKind = fresh.userKind;
          token.organizationId = fresh.organizationId ?? null;
          token.emailVerified = isEmailVerified(fresh);
          if (fresh.organization) {
            token.subscriptionStatus = fresh.organization.subscriptionStatus;
            token.subscriptionEndsAt =
              fresh.organization.subscriptionEndsAt?.toISOString() ?? null;
            token.trialEndsAt =
              fresh.organization.trialEndsAt?.toISOString() ?? null;
            token.organizationName = fresh.organization.name;
          }
        }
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
        session.user.trialEndsAt = (token.trialEndsAt as string | null) ?? null;
        session.user.subscriptionEndsAt =
          (token.subscriptionEndsAt as string | null) ?? null;
        session.user.emailVerified = Boolean(token.emailVerified);
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
  useSecureCookies: process.env.NODE_ENV === "production",
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
    updateAge: 24 * 60 * 60,
  },
  cookies: {
    sessionToken: {
      name:
        process.env.NODE_ENV === "production"
          ? "__Secure-next-auth.session-token"
          : "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};

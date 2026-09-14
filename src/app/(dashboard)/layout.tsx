import { Sidebar } from "./components/Sidebar";
import { Navbar } from "./components/Navbar";
import { DashboardProviders } from "./components/DashboardProviders";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { UserKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getLastSuccessfulPaymentDate,
  lastSuccessfulPaymentNeededForAccessCheck,
  subscriptionNeedsBillingRedirect,
} from "@/lib/subscription-lifecycle";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (session.user.userKind === UserKind.PLATFORM_ADMIN) {
    redirect("/platform");
  }

  if (session.user.organizationId) {
    const org = await prisma.organization.findUnique({
      where: { id: session.user.organizationId },
      select: {
        subscriptionStatus: true,
        trialEndsAt: true,
        subscriptionEndsAt: true,
        onboardingModeAtSignup: true,
        planId: true,
        plan: { select: { interval: true } },
      },
    });

    if (org) {
      const now = new Date();
      const lastPaidAt = lastSuccessfulPaymentNeededForAccessCheck(org, now)
        ? await getLastSuccessfulPaymentDate(session.user.organizationId)
        : null;
      if (subscriptionNeedsBillingRedirect(org, now, lastPaidAt)) {
        redirect("/billing");
      }
    }
  }

  if (!session.user.emailVerified) {
    redirect("/verify-email");
  }

  return (
    <DashboardProviders>
      <div className="flex h-screen overflow-hidden print:h-auto print:overflow-visible">
        <Sidebar />
        <div className="flex flex-1 flex-col overflow-hidden w-full lg:w-auto print:overflow-visible print:h-auto">
          <Navbar />
          <main className="flex-1 overflow-y-auto bg-background p-3 sm:p-4 print:overflow-visible print:p-0">
            <div className="mx-auto w-full max-w-7xl print:max-w-none">{children}</div>
          </main>
        </div>
      </div>
    </DashboardProviders>
  );
}

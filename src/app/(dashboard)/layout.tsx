import { Sidebar } from "./components/Sidebar";
import { Navbar } from "./components/Navbar";
import { SidebarProvider } from "./components/SidebarContext";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SubscriptionStatus, UserKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";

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

  if (
    session.user.subscriptionStatus === SubscriptionStatus.PENDING_PAYMENT
  ) {
    redirect("/billing");
  }

  if (
    session.user.organizationId &&
    session.user.subscriptionStatus === SubscriptionStatus.TRIALING
  ) {
    const org = await prisma.organization.findUnique({
      where: { id: session.user.organizationId },
      select: { trialEndsAt: true },
    });
    if (org?.trialEndsAt && new Date() > org.trialEndsAt) {
      redirect("/billing");
    }
  }

  if (!session.user.emailVerified) {
    redirect("/verify-email");
  }

  return (
    <SidebarProvider>
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <div className="flex flex-1 flex-col overflow-hidden w-full lg:w-auto">
          <Navbar />
          <main className="flex-1 overflow-y-auto bg-background p-3 sm:p-4 print:overflow-visible print:p-0">
            <div className="mx-auto w-full max-w-7xl print:max-w-none">{children}</div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

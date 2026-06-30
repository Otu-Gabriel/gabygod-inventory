import { PlatformSidebar } from "./components/PlatformSidebar";
import { PlatformNavbar } from "./components/PlatformNavbar";
import { SidebarProvider } from "@/app/(dashboard)/components/SidebarContext";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { UserKind } from "@prisma/client";

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (session.user.userKind !== UserKind.PLATFORM_ADMIN) {
    redirect("/");
  }

  return (
    <SidebarProvider>
      <div className="flex h-screen overflow-hidden">
        <PlatformSidebar />
        <div className="flex flex-1 flex-col overflow-hidden w-full lg:w-auto">
          <PlatformNavbar />
          <main className="flex-1 overflow-y-auto bg-background p-4 sm:p-6">
            <div className="max-w-7xl mx-auto w-full">{children}</div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

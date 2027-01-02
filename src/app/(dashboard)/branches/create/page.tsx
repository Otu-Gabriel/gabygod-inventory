import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { BranchesSettings } from "@/app/(dashboard)/settings/components/BranchesSettings";

export default async function BranchCreatePage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (!hasPermission(session.user.permissions, Permission.MANAGE_BRANCHES)) {
    redirect("/");
  }

  return (
    <div className="space-y-4">
      <BranchesSettings standaloneCreate />
    </div>
  );
}

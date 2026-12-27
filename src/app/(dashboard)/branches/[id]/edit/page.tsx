import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { BranchesSettings } from "@/app/(dashboard)/settings/components/BranchesSettings";

export default async function BranchEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (!hasPermission(session.user.permissions, Permission.MANAGE_BRANCHES)) {
    redirect("/");
  }

  const { id } = await params;

  return (
    <div className="space-y-4">
      <BranchesSettings initialEditBranchId={id} standalone />
    </div>
  );
}

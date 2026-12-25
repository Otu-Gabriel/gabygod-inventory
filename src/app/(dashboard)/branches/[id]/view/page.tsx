import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { BranchViewPage as BranchViewClient } from "./components/BranchViewClient";

export default async function BranchViewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (
    !hasPermission(session.user.permissions, Permission.MANAGE_BRANCHES)
  ) {
    redirect("/");
  }

  const { id } = await params;

  return (
    <div className="space-y-4">
      <BranchViewClient branchId={id} />
    </div>
  );
}

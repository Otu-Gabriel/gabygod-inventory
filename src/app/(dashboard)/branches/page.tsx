import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { BranchesTable } from "./components/BranchesTable";

export default async function BranchesPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (
    !hasPermission(session.user.permissions, Permission.MANAGE_BRANCHES)
  ) {
    redirect("/");
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
          Branches
        </h1>
        <p className="text-muted-foreground">
          Manage business locations, assign products, and set per-branch stock
          and prices.
        </p>
      </div>
      <BranchesTable />
    </div>
  );
}

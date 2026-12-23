import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ExpensesPageClient } from "./components/ExpensesPageClient";
import {
  branchScopeToActiveId,
  resolveServerBranchScope,
} from "@/lib/branch-server";

export default async function ExpensesPage() {
  const session = await getServerSession(authOptions);

  if (
    !session ||
    !hasPermission(session.user.permissions, Permission.VIEW_EXPENSES)
  ) {
    redirect("/");
  }

  const branchScope = await resolveServerBranchScope(session);

  return (
    <ExpensesPageClient
      branchScope={branchScope}
      initialActiveBranchId={branchScopeToActiveId(branchScope)}
    />
  );
}
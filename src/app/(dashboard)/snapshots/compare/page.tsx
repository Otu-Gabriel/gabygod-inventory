import { Suspense } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SnapshotCompareSkeleton } from "@/components/ui/table-skeletons";
import { SnapshotCompareClient } from "../components/SnapshotCompareClient";

export default async function SnapshotComparePage() {
  const session = await getServerSession(authOptions);

  if (
    !session ||
    !(
      hasPermission(session.user.permissions, Permission.FULL_ACCESS) ||
      hasPermission(
        session.user.permissions,
        Permission.VIEW_INVENTORY_SNAPSHOTS
      )
    )
  ) {
    redirect("/");
  }

  return (
    <Suspense fallback={<SnapshotCompareSkeleton />}>
      <SnapshotCompareClient />
    </Suspense>
  );
}

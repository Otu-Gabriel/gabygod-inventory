import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SnapshotsPageClient } from "./components/SnapshotsPageClient";

export default async function SnapshotsPage() {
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

  return <SnapshotsPageClient />;
}

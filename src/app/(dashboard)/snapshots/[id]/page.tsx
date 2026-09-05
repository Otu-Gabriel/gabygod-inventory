import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SnapshotDetailClient } from "../components/SnapshotDetailClient";

interface SnapshotDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function SnapshotDetailPage({
  params,
}: SnapshotDetailPageProps) {
  const session = await getServerSession(authOptions);
  const { id } = await params;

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

  return <SnapshotDetailClient snapshotId={id} />;
}

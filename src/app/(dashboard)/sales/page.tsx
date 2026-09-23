import { SalesPageClient } from "./components/SalesPageClient";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { DEFAULT_PAGE_SIZE } from "@/lib/api-pagination";
import { fetchWithSessionCookies } from "@/lib/rsc-session-fetch";

type SalesListPayload = {
  sales: unknown[];
  pagination?: {
    page?: number;
    total?: number;
    totalPages?: number;
  };
};

export default async function SalesPage() {
  const session = await getServerSession(authOptions);

  if (
    !session ||
    !hasPermission(session.user.permissions, Permission.VIEW_SALES)
  ) {
    redirect("/");
  }

  const canCreate = hasPermission(
    session.user.permissions,
    Permission.CREATE_SALES
  );

  const initialSales = await fetchWithSessionCookies<SalesListPayload>(
    `/api/sales?page=1&limit=${DEFAULT_PAGE_SIZE}`
  );

  return (
    <div className="space-y-4">
      <SalesPageClient canCreate={canCreate} initialSales={initialSales} />
    </div>
  );
}

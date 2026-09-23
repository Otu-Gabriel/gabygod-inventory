import { InstallmentsPageClient } from "./components/InstallmentsPageClient";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { DEFAULT_PAGE_SIZE } from "@/lib/api-pagination";
import { fetchWithSessionCookies } from "@/lib/rsc-session-fetch";

type InstallmentsListPayload = {
  plans: unknown[];
  pagination?: {
    total?: number;
    totalPages?: number;
  };
};

export default async function InstallmentsPage() {
  const session = await getServerSession(authOptions);

  if (
    !session ||
    !hasPermission(session.user.permissions, Permission.VIEW_INSTALLMENTS)
  ) {
    redirect("/");
  }

  const initialPlans = await fetchWithSessionCookies<InstallmentsListPayload>(
    `/api/installments?page=1&limit=${DEFAULT_PAGE_SIZE}`
  );

  return <InstallmentsPageClient initialPlans={initialPlans} />;
}

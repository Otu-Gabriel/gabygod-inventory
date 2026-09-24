import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ExpensesPageClient } from "./components/ExpensesPageClient";
import { DEFAULT_PAGE_SIZE } from "@/lib/api-pagination";
import { fetchWithSessionCookies } from "@/lib/rsc-session-fetch";

type ExpensesListPayload = {
  expenses: unknown[];
  pagination?: {
    total?: number;
    totalPages?: number;
  };
};

export default async function ExpensesPage() {
  const session = await getServerSession(authOptions);

  if (
    !session ||
    !hasPermission(session.user.permissions, Permission.VIEW_EXPENSES)
  ) {
    redirect("/");
  }

  const initialExpenses = await fetchWithSessionCookies<ExpensesListPayload>(
    `/api/expenses?page=1&limit=${DEFAULT_PAGE_SIZE}`
  );

  return <ExpensesPageClient initialData={initialExpenses as never} />;
}

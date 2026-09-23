import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redirect } from "next/navigation";
import { CustomersTable } from "./components/CustomersTable";
import { CustomerStatisticsCards } from "./components/CustomerStatisticsCards";
import { DEFAULT_PAGE_SIZE } from "@/lib/api-pagination";
import { fetchWithSessionCookies } from "@/lib/rsc-session-fetch";

type CustomersListPayload = {
  customers: unknown[];
  pagination?: {
    total?: number;
    totalPages?: number;
  };
};

export default async function CustomersPage() {
  const session = await getServerSession(authOptions);

  if (
    !session ||
    !hasPermission(session.user.permissions, Permission.VIEW_CUSTOMERS)
  ) {
    redirect("/");
  }

  const initialCustomers = await fetchWithSessionCookies<CustomersListPayload>(
    `/api/customers?page=1&limit=${DEFAULT_PAGE_SIZE}`
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
          Customers
        </h1>
        <p className="text-muted-foreground">
          Manage your customers and view their purchase history
        </p>
      </div>
      <CustomerStatisticsCards />
      <CustomersTable initialData={initialCustomers as never} />
    </div>
  );
}

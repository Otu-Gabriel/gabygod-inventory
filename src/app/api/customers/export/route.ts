import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { requireLimit } from "@/lib/entitlements";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.EXPORT_REPORTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;


    await requireLimit(orgId, "exports");
    const searchParams = request.nextUrl.searchParams;
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "";

    const where: any = { organizationId: orgId };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
      ];
    }
    if (status) {
      where.status = status;
    }

    const customers = await prisma.customer.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { sales: true },
        },
      },
    });

    // Calculate statistics for each customer
    const customersWithStats = await Promise.all(
      customers.map(async (customer) => {
        const sales = await prisma.sale.findMany({
          where: { customerId: customer.id, organizationId: orgId },
          select: { totalAmount: true },
        });

        const totalSpent = sales.reduce((sum, sale) => sum + sale.totalAmount, 0);

        return {
          ...customer,
          totalSales: sales.length,
          totalSpent,
        };
      })
    );

    // Generate CSV
    const headers = [
      "Name",
      "Email",
      "Phone",
      "Address",
      "City",
      "State",
      "Country",
      "Postal Code",
      "Status",
      "Tags",
      "Total Sales",
      "Total Spent",
      "Created At",
    ];

    const rows = customersWithStats.map((customer) => [
      customer.name,
      customer.email || "",
      customer.phone || "",
      customer.address || "",
      customer.city || "",
      customer.state || "",
      customer.country || "",
      customer.postalCode || "",
      customer.status,
      customer.tags.join("; "),
      customer.totalSales.toString(),
      customer.totalSpent.toString(),
      customer.createdAt.toISOString(),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      ),
    ].join("\n");

    return new NextResponse(csvContent, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="customers-export-${new Date().toISOString().split("T")[0]}.csv"`,
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error exporting customers:", error);
    return NextResponse.json(
      { error: "Failed to export customers" },
      { status: 500 }
    );
  }
}









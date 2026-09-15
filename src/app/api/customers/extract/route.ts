import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";

export async function POST() {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.CREATE_CUSTOMERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const [saleIdentities, existingCustomers] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          customerName: string;
          customerEmail: string | null;
          customerPhone: string | null;
        }>
      >`
        SELECT DISTINCT s."customerName" AS "customerName",
               s."customerEmail" AS "customerEmail",
               s."customerPhone" AS "customerPhone"
        FROM "Sale" s
        WHERE s."organizationId" = ${orgId}
          AND s."customerName" IS NOT NULL
          AND TRIM(s."customerName") <> ''
      `,
      prisma.customer.findMany({
        where: { organizationId: orgId },
        select: { id: true, name: true, email: true, phone: true },
      }),
    ]);

    const uniqueCustomers = new Map<
      string,
      {
        customerName: string;
        customerEmail: string | null;
        customerPhone: string | null;
      }
    >();

    for (const sale of saleIdentities) {
      const key = `${sale.customerName.toLowerCase()}|${(sale.customerEmail || "").toLowerCase()}|${sale.customerPhone || ""}`;
      if (!uniqueCustomers.has(key)) {
        uniqueCustomers.set(key, sale);
      }
    }

    const matchCustomer = (sale: {
      customerName: string;
      customerEmail: string | null;
      customerPhone: string | null;
    }) => {
      const nameLower = sale.customerName.toLowerCase();
      return existingCustomers.find((customer) => {
        if (customer.name.toLowerCase() === nameLower) return true;
        if (
          sale.customerEmail &&
          customer.email &&
          customer.email === sale.customerEmail
        ) {
          return true;
        }
        if (
          sale.customerPhone &&
          customer.phone &&
          customer.phone === sale.customerPhone
        ) {
          return true;
        }
        return false;
      });
    };

    const identities = Array.from(uniqueCustomers.values());
    const toCreate = identities.filter((sale) => !matchCustomer(sale));

    if (toCreate.length > 0) {
      await prisma.customer.createMany({
        data: toCreate.map((sale) => ({
          organizationId: orgId,
          name: sale.customerName,
          email: sale.customerEmail || null,
          phone: sale.customerPhone || null,
          status: "active",
        })),
      });
      const createdCustomers = await prisma.customer.findMany({
        where: { organizationId: orgId },
        select: { id: true, name: true, email: true, phone: true },
      });
      existingCustomers.splice(0, existingCustomers.length, ...createdCustomers);
    }

    let linked = 0;
    const errors: string[] = [];

    for (const sale of identities) {
      const customer = matchCustomer(sale);
      if (!customer) {
        errors.push(`Could not resolve customer ${sale.customerName}`);
        continue;
      }

      try {
        const updateResult = await prisma.sale.updateMany({
          where: {
            organizationId: orgId,
            customerName: sale.customerName,
            ...(sale.customerEmail
              ? { customerEmail: sale.customerEmail }
              : {}),
            ...(sale.customerPhone
              ? { customerPhone: sale.customerPhone }
              : {}),
            customerId: null,
          },
          data: { customerId: customer.id },
        });
        linked += updateResult.count;
      } catch (error: any) {
        errors.push(
          `Error processing customer ${sale.customerName}: ${error.message}`
        );
      }
    }

    return NextResponse.json({
      success: true,
      summary: {
        customersCreated: toCreate.length,
        customersSkipped: identities.length - toCreate.length,
        salesLinked: linked,
        errors: errors.length,
      },
      errors: errors.slice(0, 10),
    });
  } catch (error: any) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error during customer extraction:", error);
    return NextResponse.json(
      { error: error.message || "Failed to extract customers" },
      { status: 500 }
    );
  }
}

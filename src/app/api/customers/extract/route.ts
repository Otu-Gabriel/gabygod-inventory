import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.CREATE_CUSTOMERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const allSales = await prisma.sale.findMany({
      where: { organizationId: orgId },
      select: {
        customerName: true,
        customerEmail: true,
        customerPhone: true,
        customerId: true,
      },
    });

    const uniqueCustomers = new Map<
      string,
      {
        customerName: string;
        customerEmail: string | null;
        customerPhone: string | null;
      }
    >();

    for (const sale of allSales) {
      if (!sale.customerName) continue;

      const key = `${sale.customerName.toLowerCase()}|${sale.customerEmail?.toLowerCase() || ""}|${sale.customerPhone || ""}`;

      if (!uniqueCustomers.has(key)) {
        uniqueCustomers.set(key, {
          customerName: sale.customerName,
          customerEmail: sale.customerEmail,
          customerPhone: sale.customerPhone,
        });
      }
    }

    const sales = Array.from(uniqueCustomers.values());

    let created = 0;
    let skipped = 0;
    let linked = 0;
    const errors: string[] = [];

    for (const sale of sales) {
      if (!sale.customerName) {
        skipped++;
        continue;
      }

      try {
        const existing = await prisma.customer.findFirst({
          where: {
            organizationId: orgId,
            OR: [
              { name: { equals: sale.customerName, mode: "insensitive" } },
              ...(sale.customerEmail ? [{ email: sale.customerEmail }] : []),
              ...(sale.customerPhone ? [{ phone: sale.customerPhone }] : []),
            ],
          },
        });

        let customerId: string;

        if (existing) {
          customerId = existing.id;
          skipped++;
        } else {
          const customer = await prisma.customer.create({
            data: {
              organizationId: orgId,
              name: sale.customerName,
              email: sale.customerEmail || null,
              phone: sale.customerPhone || null,
              status: "active",
            },
          });
          customerId = customer.id;
          created++;
        }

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
          data: {
            customerId,
          },
        });

        linked += updateResult.count;
      } catch (error: any) {
        errors.push(
          `Error processing customer ${sale.customerName}: ${error.message}`
        );
        console.error(
          `Error processing customer ${sale.customerName}:`,
          error.message
        );
      }
    }

    return NextResponse.json({
      success: true,
      summary: {
        customersCreated: created,
        customersSkipped: skipped,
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

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { auditLogger, getRequestMetadata } from "@/lib/audit";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_CUSTOMERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const customer = await prisma.customer.findFirst({
      where: { id, organizationId: orgId },
    });

    if (!customer) {
      return NextResponse.json(
        { error: "Customer not found" },
        { status: 404 }
      );
    }

    const saleWhere = { customerId: id, organizationId: orgId };

    const [sales, salesCount, spentAgg, dateAgg, activeInstallments, pendingRows] =
      await Promise.all([
        prisma.sale.findMany({
          where: saleWhere,
          orderBy: { saleDate: "desc" },
          take: 100,
          include: {
            items: {
              include: {
                product: { select: { id: true, name: true } },
              },
            },
            user: { select: { name: true } },
            installmentPlan: {
              include: {
                payments: {
                  select: {
                    id: true,
                    status: true,
                    amount: true,
                    paidAmount: true,
                    dueDate: true,
                    installmentNumber: true,
                  },
                },
              },
            },
          },
        }),
        prisma.sale.count({ where: saleWhere }),
        prisma.sale.aggregate({
          where: saleWhere,
          _sum: { totalAmount: true },
        }),
        prisma.sale.aggregate({
          where: saleWhere,
          _min: { saleDate: true },
          _max: { saleDate: true },
        }),
        prisma.installmentPlan.count({
          where: { status: "active", sale: saleWhere },
        }),
        prisma.installmentPayment.aggregate({
          where: {
            status: { in: ["pending", "overdue"] },
            installmentPlan: { sale: saleWhere },
          },
          _sum: { amount: true, paidAmount: true },
        }),
      ]);

    const totalSpent = spentAgg._sum.totalAmount ?? 0;
    const pendingPayments =
      (pendingRows._sum.amount ?? 0) - (pendingRows._sum.paidAmount ?? 0);

    return NextResponse.json({
      ...customer,
      sales,
      _count: { sales: salesCount },
      statistics: {
        totalSales: salesCount,
        totalSpent,
        averageOrderValue: salesCount > 0 ? totalSpent / salesCount : 0,
        lastPurchaseDate: dateAgg._max.saleDate,
        firstPurchaseDate: dateAgg._min.saleDate,
        activeInstallments,
        pendingPayments,
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching customer:", error);
    return NextResponse.json(
      { error: "Failed to fetch customer" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.EDIT_CUSTOMERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }


    const orgId = ctx.organizationId;
    const body = await request.json();
    const {
      name,
      email,
      phone,
      address,
      city,
      state,
      country,
      postalCode,
      notes,
      tags,
      status,
    } = body;

    // Check if customer exists
    const existingCustomer = await prisma.customer.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!existingCustomer) {
      return NextResponse.json(
        { error: "Customer not found" },
        { status: 404 }
      );
    }

    // Check if email or phone conflicts with another customer
    if (email || phone) {
      const conflict = await prisma.customer.findFirst({
        where: {
          organizationId: orgId,
          id: { not: id },
          OR: [
            ...(email ? [{ email }] : []),
            ...(phone ? [{ phone }] : []),
          ],
        },
      });

      if (conflict) {
        return NextResponse.json(
          { error: "Email or phone already belongs to another customer" },
          { status: 400 }
        );
      }
    }

    const customer = await prisma.customer.update({ where: { id: id },
      data: {
        ...(name && { name }),
        ...(email !== undefined && { email: email || null }),
        ...(phone !== undefined && { phone: phone || null }),
        ...(address !== undefined && { address: address || null }),
        ...(city !== undefined && { city: city || null }),
        ...(state !== undefined && { state: state || null }),
        ...(country !== undefined && { country: country || null }),
        ...(postalCode !== undefined && { postalCode: postalCode || null }),
        ...(notes !== undefined && { notes: notes || null }),
        ...(tags !== undefined && { tags: tags || [] }),
        ...(status && { status }),
      },
    });

    // Log audit
    const metadata = getRequestMetadata(request);
    await auditLogger.customerUpdated(
      ctx.userId,
      customer.id,
      customer.name,
      body,
      {
        ipAddress: metadata.ipAddress ?? undefined,
        userAgent: metadata.userAgent ?? undefined,
      }
    );

    return NextResponse.json(customer);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error updating customer:", error);
    return NextResponse.json(
      { error: "Failed to update customer" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.DELETE_CUSTOMERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const customer = await prisma.customer.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!customer) {
      return NextResponse.json(
        { error: "Customer not found" },
        { status: 404 }
      );
    }

    // Check if customer has sales
    const salesCount = await prisma.sale.count({
      where: { organizationId: orgId, customerId: id },
    });

    if (salesCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete customer with ${salesCount} sale(s). Please remove or reassign sales first.`,
        },
        { status: 400 }
      );
    }

    await prisma.customer.delete({ where: { id: id },
    });

    // Log audit
    const metadata = getRequestMetadata(request);
    await auditLogger.customerDeleted(
      ctx.userId,
      customer.id,
      customer.name,
      {
        ipAddress: metadata.ipAddress ?? undefined,
        userAgent: metadata.userAgent ?? undefined,
      }
    );

    return NextResponse.json({ message: "Customer deleted successfully" });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error deleting customer:", error);
    return NextResponse.json(
      { error: "Failed to delete customer" },
      { status: 500 }
    );
  }
}









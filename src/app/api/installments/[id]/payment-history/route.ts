import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { formatPaymentMethodLabel } from "@/lib/sale-payments";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_INSTALLMENTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const plan = await prisma.installmentPlan.findFirst({
      where: { id, sale: { organizationId: orgId } },
      select: {
        id: true,
        downPayment: true,
        createdAt: true,
        sale: {
          select: {
            payments: {
              where: { amount: { gt: 0 } },
              orderBy: { sortOrder: "asc" },
              select: { method: true, amount: true },
            },
            paymentMethod: true,
            user: { select: { name: true, email: true } },
          },
        },
      },
    });
    if (!plan) {
      return NextResponse.json(
        { error: "Installment plan not found" },
        { status: 404 }
      );
    }

    const collections = await prisma.installmentCollection.findMany({
      where: { installmentPlanId: id },
      include: {
        lines: { orderBy: { sortOrder: "asc" } },
        recordedBy: { select: { name: true, email: true } },
      },
      orderBy: { paidAt: "desc" },
    });

    const collectionHistory = collections.map((collection) => ({
      id: collection.id,
      kind: "collection" as const,
      amount: collection.totalAmount,
      paidAt: collection.paidAt,
      notes: collection.notes,
      methods: collection.lines.map((line) => ({
        method: line.method,
        label: formatPaymentMethodLabel(line.method),
        amount: line.amount,
      })),
      recordedBy: collection.recordedBy
        ? {
            name: collection.recordedBy.name,
            email: collection.recordedBy.email,
          }
        : null,
    }));

    const downHistory =
      plan.downPayment > 0
        ? [
            {
              id: `${id}-down`,
              kind: "down_payment" as const,
              amount: plan.downPayment,
              paidAt: plan.createdAt,
              notes: "Down payment at sale",
              methods: (
                plan.sale.payments.length > 0
                  ? plan.sale.payments
                  : plan.sale.paymentMethod &&
                      plan.sale.paymentMethod !== "split"
                    ? [
                        {
                          method: plan.sale.paymentMethod,
                          amount: plan.downPayment,
                        },
                      ]
                    : [{ method: "cash", amount: plan.downPayment }]
              ).map((line) => ({
                method: line.method,
                label: formatPaymentMethodLabel(line.method),
                amount: line.amount,
              })),
              recordedBy: plan.sale.user
                ? {
                    name: plan.sale.user.name,
                    email: plan.sale.user.email,
                  }
                : null,
            },
          ]
        : [];

    const paymentHistory = [...collectionHistory, ...downHistory].sort(
      (a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime()
    );

    return NextResponse.json({ paymentHistory });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching payment history:", error);
    return NextResponse.json(
      { error: "Failed to fetch payment history" },
      { status: 500 }
    );
  }
}

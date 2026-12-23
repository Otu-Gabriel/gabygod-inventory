import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import { roundMoney, installmentDue } from "@/lib/utils";
import {
  isSalePaymentMethod,
  parseSalePaymentsInput,
  salePaymentsMatchDue,
  salePaymentsTotal,
  summarizeSalePaymentMethod,
} from "@/lib/sale-payments";
import { collectionLinesForSave } from "@/lib/installment-collections";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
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
    });
    if (!plan) {
      return NextResponse.json(
        { error: "Installment plan not found" },
        { status: 404 }
      );
    }

    const payments = await prisma.installmentPayment.findMany({
      where: { installmentPlanId: id },
      orderBy: { installmentNumber: "asc" },
    });

    return NextResponse.json({ payments });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching payments:", error);
    return NextResponse.json(
      { error: "Failed to fetch payments" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.RECORD_PAYMENTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;
    const body = await request.json();
    const { paymentIds, amount, paymentMethod, payments, notes } = body;

    if (!paymentIds || !Array.isArray(paymentIds) || paymentIds.length === 0) {
      return NextResponse.json(
        { error: "Payment IDs are required" },
        { status: 400 }
      );
    }

    const parsedPayments =
      parseSalePaymentsInput(payments) ??
      (typeof paymentMethod === "string" &&
      isSalePaymentMethod(paymentMethod) &&
      Number(amount) > 0
        ? [{ method: paymentMethod, amount: roundMoney(Number(amount)) }]
        : null);

    if (!parsedPayments || parsedPayments.length === 0) {
      return NextResponse.json(
        { error: "Valid payment methods and amounts are required" },
        { status: 400 }
      );
    }

    const paymentAmountRounded = salePaymentsTotal(parsedPayments);
    if (paymentAmountRounded <= 0) {
      return NextResponse.json(
        { error: "Valid payment amount is required" },
        { status: 400 }
      );
    }

    if (
      amount != null &&
      Number.isFinite(Number(amount)) &&
      !salePaymentsMatchDue(parsedPayments, Number(amount))
    ) {
      return NextResponse.json(
        { error: "Payment methods must add up to the amount received" },
        { status: 400 }
      );
    }

    const plan = await prisma.installmentPlan.findFirst({
      where: { id, sale: { organizationId: orgId } },
      include: {
        sale: { select: { branchId: true } },
        payments: {
          orderBy: { installmentNumber: "asc" },
        },
      },
    });

    if (!plan) {
      return NextResponse.json(
        { error: "Installment plan not found" },
        { status: 404 }
      );
    }

    const paymentsToUpdate = await prisma.installmentPayment.findMany({
      where: {
        id: { in: paymentIds },
        installmentPlanId: id,
      },
      orderBy: { installmentNumber: "asc" },
    });

    if (paymentsToUpdate.length === 0) {
      return NextResponse.json(
        { error: "No valid payments found" },
        { status: 400 }
      );
    }

    const totalDue = roundMoney(
      paymentsToUpdate.reduce(
        (sum, payment) =>
          sum + installmentDue(payment.amount, payment.paidAmount),
        0
      )
    );

    if (paymentAmountRounded > totalDue) {
      return NextResponse.json(
        { error: `Payment amount exceeds total due (${totalDue})` },
        { status: 400 }
      );
    }

    const storedMethod = summarizeSalePaymentMethod(parsedPayments);
    const collectionLines = collectionLinesForSave(parsedPayments);
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      let remainingAmount = paymentAmountRounded;
      const updatedPayments = [];

      for (const payment of paymentsToUpdate) {
        if (remainingAmount <= 0) break;

        const remainingDue = installmentDue(payment.amount, payment.paidAmount);
        if (remainingDue <= 0) continue;

        const applied = Math.min(remainingAmount, remainingDue);
        const newPaidAmount = roundMoney(payment.paidAmount + applied);
        const isFullyPaid =
          newPaidAmount >= roundMoney(payment.amount) ||
          installmentDue(payment.amount, newPaidAmount) <= 0;
        const status = isFullyPaid
          ? "paid"
          : newPaidAmount > 0
            ? "partial"
            : payment.status;

        const updatedPayment = await tx.installmentPayment.update({
          where: { id: payment.id },
          data: {
            paidAmount: newPaidAmount,
            status,
            paymentDate: now,
            paymentMethod: storedMethod,
            notes: notes || payment.notes,
          },
        });

        updatedPayments.push({
          payment: updatedPayment,
          applied,
        });
        remainingAmount = roundMoney(remainingAmount - applied);
      }

      await tx.installmentCollection.create({
        data: {
          installmentPlanId: id,
          recordedById: ctx.userId,
          totalAmount: paymentAmountRounded,
          notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
          paidAt: now,
          lines: {
            create: collectionLines,
          },
        },
      });

      const allPayments = await tx.installmentPayment.findMany({
        where: { installmentPlanId: id },
      });
      const actualTotalPaid = allPayments.reduce(
        (sum, payment) => sum + payment.paidAmount,
        0
      );

      let planStatus = plan.status;
      if (actualTotalPaid >= plan.remainingAmount) {
        planStatus = "completed";
      }

      await tx.installmentPlan.update({
        where: { id },
        data: { status: planStatus },
      });

      await tx.installmentPayment.updateMany({
        where: {
          installmentPlanId: id,
          status: "pending",
          dueDate: { lt: now },
        },
        data: { status: "overdue" },
      });

      return updatedPayments;
    });

    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx), {
      branchId: plan.sale.branchId,
    });
    await auditLogger.paymentRecorded(
      ctx.userId,
      id,
      id,
      paymentAmountRounded,
      metadata
    );

    return NextResponse.json({
      message: "Payment recorded successfully",
      payments: result.map((row) => row.payment),
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error recording payment:", error);
    return NextResponse.json(
      { error: "Failed to record payment" },
      { status: 500 }
    );
  }
}

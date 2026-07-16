import { NextRequest, NextResponse } from "next/server";
import { Permission, AuditAction, AuditEntity } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";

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
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_INSTALLMENTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const plan = await prisma.installmentPlan.findFirst({
      where: { id, sale: { organizationId: orgId } },
      select: { id: true },
    });
    if (!plan) {
      return NextResponse.json(
        { error: "Installment plan not found" },
        { status: 404 }
      );
    }

    const payments = await prisma.installmentPayment.findMany({
      where: { installmentPlanId: id },
      orderBy: { paymentDate: "desc" },
    });

    // Get audit logs for these payments
    const paymentIds = payments
      .filter((p) => p.paymentDate !== null)
      .map((p) => p.id);

    const auditLogs = await prisma.auditLog.findMany({
      where: {
        organizationId: orgId,
        entity: AuditEntity.INSTALLMENT_PAYMENT,
        entityId: { in: paymentIds },
        action: AuditAction.CREATE,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // Combine payment data with audit log data
    const paymentHistory = payments
      .filter((p) => p.paymentDate !== null)
      .map((payment) => {
        const auditLog = auditLogs.find((log) => log.entityId === payment.id);
        return {
          paymentId: payment.id,
          installmentNumber: payment.installmentNumber,
          amount: payment.paidAmount,
          paymentDate: payment.paymentDate,
          paymentMethod: payment.paymentMethod,
          notes: payment.notes,
          recordedBy: auditLog
            ? {
                name: auditLog.user.name,
                email: auditLog.user.email,
                recordedAt: auditLog.createdAt,
              }
            : null,
        };
      })
      .sort(
        (a, b) =>
          new Date(b.paymentDate!).getTime() -
          new Date(a.paymentDate!).getTime()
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


import type { InstallmentPlan, InstallmentPayment, InstallmentPricingAdjustment } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { computeInstallmentPricing } from "@/lib/installment-pricing";
import { roundMoney, installmentDue } from "@/lib/utils";

export class InstallmentPlanSyncError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InstallmentPlanSyncError";
  }
}

type PlanWithPayments = InstallmentPlan & { payments: InstallmentPayment[] };

export function computeTotalCollected(
  plan: Pick<InstallmentPlan, "downPayment">,
  payments: Pick<InstallmentPayment, "paidAmount">[]
): number {
  const installmentPaid = payments.reduce((sum, p) => sum + p.paidAmount, 0);
  return roundMoney(plan.downPayment + installmentPaid);
}

/**
 * After sale line items change, re-apply stored pricing rules and redistribute
 * the remaining balance across open (unpaid/partial) installments.
 */
export async function syncInstallmentPlanWithCatalogTotal(
  plan: PlanWithPayments,
  catalogTotal: number
): Promise<{ finalTotal: number; catalogTotal: number }> {
  const adjustmentValue = Number(plan.adjustmentValue ?? 0);
  const pricing = computeInstallmentPricing(
    catalogTotal,
    plan.pricingAdjustment,
    adjustmentValue
  );
  const newTotal = pricing.finalTotal;
  const totalCollected = computeTotalCollected(plan, plan.payments);

  if (totalCollected > newTotal + 0.009) {
    throw new InstallmentPlanSyncError(
      "Cannot reduce the sale total below the amount already collected (down payment + installment payments)."
    );
  }

  const balanceDue = roundMoney(Math.max(0, newTotal - totalCollected));
  const openPayments = plan.payments
    .filter((p) => installmentDue(p.amount, p.paidAmount) > 0.009)
    .sort((a, b) => a.installmentNumber - b.installmentNumber);

  const closedPayments = plan.payments.filter(
    (p) => installmentDue(p.amount, p.paidAmount) <= 0.009
  );

  const updates: Array<{ id: string; amount: number; status: string }> = [];

  if (openPayments.length === 0) {
    if (balanceDue > 0.009) {
      throw new InstallmentPlanSyncError(
        "All installments are marked paid but the new total exceeds collected payments. Record an adjustment manually."
      );
    }
  } else {
    let distributed = 0;
    const baseShare = roundMoney(balanceDue / openPayments.length);

    openPayments.forEach((payment, index) => {
      const isLast = index === openPayments.length - 1;
      const share = isLast
        ? roundMoney(balanceDue - distributed)
        : baseShare;
      if (!isLast) distributed = roundMoney(distributed + share);

      const newAmount = roundMoney(payment.paidAmount + share);
      const newStatus =
        installmentDue(newAmount, payment.paidAmount) <= 0.009
          ? "paid"
          : payment.paidAmount > 0
            ? "partial"
            : payment.status === "overdue"
              ? "overdue"
              : "pending";

      updates.push({ id: payment.id, amount: newAmount, status: newStatus });
    });
  }

  const remainingAfterDown = roundMoney(newTotal - plan.downPayment);
  const avgInstallment =
    plan.numberOfInstallments > 0
      ? roundMoney(remainingAfterDown / plan.numberOfInstallments)
      : 0;

  await prisma.$transaction(async (tx) => {
    for (const update of updates) {
      await tx.installmentPayment.update({
        where: { id: update.id },
        data: { amount: update.amount, status: update.status },
      });
    }

    await tx.installmentPlan.update({
      where: { id: plan.id },
      data: {
        totalAmount: newTotal,
        catalogTotal: pricing.catalogTotal,
        adjustmentAmount: pricing.adjustmentAmount,
        remainingAmount: remainingAfterDown,
        installmentAmount: avgInstallment,
        status:
          balanceDue <= 0.009 && closedPayments.length === plan.payments.length
            ? "completed"
            : plan.status === "cancelled"
              ? "cancelled"
              : "active",
      },
    });
  });

  return { finalTotal: newTotal, catalogTotal: pricing.catalogTotal };
}

/** Sale statuses that deduct inventory like a completed sale. */
export function saleStatusDeductsStock(status: string): boolean {
  return status === "completed" || status === "installment";
}

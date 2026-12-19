import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { hasPermission } from "@/lib/auth";
import { auditLogger, getRequestMetadata } from "@/lib/audit";
import {
  MAX_EXPENSE_NOTES_LENGTH,
  normalizeExpenseCategory,
  parseExpenseAmount,
  parseExpenseDateInput,
  parseExpenseNotes,
} from "@/lib/expenses";
import { isSalePaymentMethod } from "@/lib/sale-payments";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const expenseUserSelect = {
  id: true,
  name: true,
} as const;

function parsePaymentMethod(raw: unknown): string | null | false {
  if (raw == null || raw === "" || raw === "none") return null;
  if (typeof raw !== "string" || !isSalePaymentMethod(raw)) return false;
  return raw;
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.EDIT_EXPENSES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const existing = await prisma.expense.findFirst({
      where: { id, organizationId: ctx.organizationId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    }

    const body = await request.json();
    const category = normalizeExpenseCategory(body.category);
    const amount = parseExpenseAmount(body.amount);
    const date =
      typeof body.date === "string" ? parseExpenseDateInput(body.date) : null;
    const notes = parseExpenseNotes(body.notes);
    const paymentMethod = parsePaymentMethod(body.paymentMethod);

    if (!category) {
      return NextResponse.json(
        { error: "Expense category is required" },
        { status: 400 }
      );
    }
    if (amount == null) {
      return NextResponse.json(
        { error: "Enter an amount greater than zero" },
        { status: 400 }
      );
    }
    if (!date) {
      return NextResponse.json(
        { error: "Expense date is required" },
        { status: 400 }
      );
    }
    if (notes === undefined) {
      return NextResponse.json(
        { error: `Notes must be ${MAX_EXPENSE_NOTES_LENGTH} characters or fewer` },
        { status: 400 }
      );
    }
    if (paymentMethod === false) {
      return NextResponse.json(
        { error: "Invalid payment method" },
        { status: 400 }
      );
    }

    const expense = await prisma.expense.update({
      where: { id },
      data: {
        date,
        amount,
        category,
        notes,
        paymentMethod,
      },
      include: {
        user: { select: expenseUserSelect },
        branch: { select: { id: true, name: true } },
      },
    });

    const metadata = getRequestMetadata(request);
    await auditLogger.expenseUpdated(
      ctx.userId,
      expense.id,
      expense.amount,
      expense.category,
      {
        date: expense.date,
        amount: expense.amount,
        category: expense.category,
        notes: expense.notes,
        paymentMethod: expense.paymentMethod,
      },
      {
        ipAddress: metadata.ipAddress ?? undefined,
        userAgent: metadata.userAgent ?? undefined,
      }
    );

    return NextResponse.json(expense);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error updating expense:", error);
    return NextResponse.json(
      { error: "Failed to update expense" },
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
      !hasPermission(ctx.session.user.permissions, Permission.DELETE_EXPENSES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const existing = await prisma.expense.findFirst({
      where: { id, organizationId: ctx.organizationId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    }

    await prisma.expense.delete({ where: { id } });

    const metadata = getRequestMetadata(request);
    await auditLogger.expenseDeleted(
      ctx.userId,
      existing.id,
      existing.amount,
      existing.category,
      {
        ipAddress: metadata.ipAddress ?? undefined,
        userAgent: metadata.userAgent ?? undefined,
      }
    );

    return NextResponse.json({ message: "Expense deleted successfully" });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error deleting expense:", error);
    return NextResponse.json(
      { error: "Failed to delete expense" },
      { status: 500 }
    );
  }
}

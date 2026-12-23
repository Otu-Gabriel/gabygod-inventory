import { NextRequest, NextResponse } from "next/server";
import { Prisma, Permission } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { hasPermission } from "@/lib/auth";
import { auditLogger, getRequestMetadata } from "@/lib/audit";
import { parsePageLimit } from "@/lib/api-pagination";
import { parseReportDateRange } from "@/lib/report-snapshot";
import {
  MAX_EXPENSE_NOTES_LENGTH,
  expenseDateWhere,
  normalizeExpenseCategory,
  parseExpenseAmount,
  parseExpenseDateInput,
  parseExpenseNotes,
} from "@/lib/expenses";
import { isSalePaymentMethod } from "@/lib/sale-payments";
import { resolveBranchScope, resolveOperationalBranchId } from "@/lib/branch";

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

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_EXPENSES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const branchScope = await resolveBranchScope({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      role: ctx.userRole,
      permissions: ctx.userPermissions,
      request,
      allowConsolidated: true,
    });
    const reportBranchId =
      branchScope.mode === "branch" ? branchScope.branchId : null;

    const searchParams = request.nextUrl.searchParams;
    const { page, limit, skip } = parsePageLimit(searchParams);
    const search = searchParams.get("search")?.trim() || "";
    const category = searchParams.get("category")?.trim() || "";
    const range = parseReportDateRange(
      searchParams.get("startDate"),
      searchParams.get("endDate")
    );

    const conditions: Prisma.ExpenseWhereInput[] = [
      expenseDateWhere(ctx.organizationId, range, reportBranchId),
    ];

    if (category && category !== "all") {
      conditions.push({ category });
    }

    if (search) {
      conditions.push({
        OR: [
          { category: { contains: search, mode: "insensitive" } },
          { notes: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.ExpenseWhereInput = { AND: conditions };

    const [expenses, total] = await Promise.all([
      prisma.expense.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        include: {
          user: { select: expenseUserSelect },
          branch: { select: { id: true, name: true } },
        },
      }),
      prisma.expense.count({ where }),
    ]);

    return NextResponse.json({
      expenses,
      branchScope,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching expenses:", error);
    return NextResponse.json(
      { error: "Failed to fetch expenses" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.CREATE_EXPENSES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const branchId = await resolveOperationalBranchId({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      role: ctx.userRole,
      permissions: ctx.userPermissions,
      request,
    });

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

    const expense = await prisma.expense.create({
      data: {
        organizationId: ctx.organizationId,
        branchId,
        userId: ctx.userId,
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
    await auditLogger.expenseCreated(
      ctx.userId,
      expense.id,
      expense.amount,
      expense.category,
      {
        ipAddress: metadata.ipAddress ?? undefined,
        userAgent: metadata.userAgent ?? undefined,
      }
    );

    return NextResponse.json(expense, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error creating expense:", error);
    return NextResponse.json(
      { error: "Failed to create expense" },
      { status: 500 }
    );
  }
}

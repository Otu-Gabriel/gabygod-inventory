import { NextRequest, NextResponse } from "next/server";
import { Permission, ReportSnapshotType } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  userCanDeleteSnapshot,
  userCanViewSnapshots,
  type InventorySnapshotCategoryRow,
  type InventorySnapshotLineData,
  type InventorySnapshotSummary,
} from "@/lib/inventory-snapshot";
import type {
  FinancialSnapshotSummary,
  SalesSnapshotSummary,
} from "@/lib/report-snapshot";
import { parseSnapshotPaginationParams } from "@/lib/snapshot-pagination";
import {
  redactFinancialSnapshotSummary,
  redactInventorySnapshotCategory,
  redactInventorySnapshotLine,
  redactInventorySnapshotSummary,
  viewerMaySeeSnapshotCost,
} from "@/lib/snapshot-cost-access";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

function serializeLine(line: {
  productId: string | null;
  sku: string;
  name: string;
  category: string;
  brandName: string | null;
  stock: number;
  minStock: number;
  price: number;
  cost: number | null;
  unit: string;
  stockValue: number;
  stockCost: number | null;
  status: string;
}): InventorySnapshotLineData {
  return {
    productId: line.productId,
    sku: line.sku,
    name: line.name,
    category: line.category,
    brandName: line.brandName,
    stock: line.stock,
    minStock: line.minStock,
    price: line.price,
    cost: line.cost,
    unit: line.unit,
    stockValue: line.stockValue,
    stockCost: line.stockCost,
    status: line.status as InventorySnapshotLineData["status"],
  };
}

function serializeSnapshot(
  snapshot: {
    id: string;
    name: string;
    note: string | null;
    snapshotType: ReportSnapshotType;
    capturedAt: Date;
    createdAt: Date;
    periodStart: Date | null;
    periodEnd: Date | null;
    periodLabel: string | null;
    includeCost: boolean;
    summary: unknown;
    categoryBreakdown: unknown;
    salesSummary: unknown;
    financialSummary: unknown;
    createdBy: { id: string; name: string; email: string };
  },
  options: {
    categoryBreakdown: InventorySnapshotCategoryRow[];
    lines: InventorySnapshotLineData[];
    categoryBreakdownTotal: number;
    linesTotal: number;
    canViewCost: boolean;
  }
) {
  const canViewCost = viewerMaySeeSnapshotCost(
    snapshot.includeCost,
    options.canViewCost
  );
  return {
    id: snapshot.id,
    name: snapshot.name,
    note: snapshot.note,
    snapshotType: snapshot.snapshotType,
    capturedAt: snapshot.capturedAt.toISOString(),
    createdAt: snapshot.createdAt.toISOString(),
    periodStart: snapshot.periodStart?.toISOString() ?? null,
    periodEnd: snapshot.periodEnd?.toISOString() ?? null,
    periodLabel: snapshot.periodLabel,
    includeCost: canViewCost,
    summary: redactInventorySnapshotSummary(
      snapshot.summary as InventorySnapshotSummary,
      canViewCost
    ),
    categoryBreakdown: options.categoryBreakdown.map((row) =>
      redactInventorySnapshotCategory(row, canViewCost)
    ),
    categoryBreakdownTotal: options.categoryBreakdownTotal,
    lines: options.lines.map((line) =>
      redactInventorySnapshotLine(line, canViewCost)
    ),
    linesTotal: options.linesTotal,
    salesSummary: snapshot.salesSummary as SalesSnapshotSummary | null,
    financialSummary: redactFinancialSnapshotSummary(
      snapshot.financialSummary as FinancialSnapshotSummary | null,
      canViewCost
    ),
    createdBy: {
      id: snapshot.createdBy.id,
      name: snapshot.createdBy.name,
    },
  };
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const ctx = await requireTenantSession();
    const permissions = ctx.session.user.permissions ?? [];
    const { id } = await context.params;

    if (!userCanViewSnapshots(permissions)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const pagination = parseSnapshotPaginationParams(request.nextUrl.searchParams);

    const snapshot = await prisma.inventorySnapshot.findFirst({
      where: { id, organizationId: ctx.organizationId },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });

    if (!snapshot) {
      return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });
    }

    const allCategories =
      snapshot.categoryBreakdown as unknown as InventorySnapshotCategoryRow[];
    const categoryBreakdownTotal =
      (snapshot.summary as InventorySnapshotSummary | null)?.totalCategories ??
      allCategories.length;

    const linesTotal = await prisma.inventorySnapshotLine.count({
      where: { snapshotId: id },
    });

    const categoryBreakdown =
      pagination.categoriesLimit > 0
        ? allCategories.slice(
            pagination.categoriesOffset,
            pagination.categoriesOffset + pagination.categoriesLimit
          )
        : [];

    const lineRows =
      pagination.linesLimit > 0
        ? await prisma.inventorySnapshotLine.findMany({
            where: { snapshotId: id },
            orderBy: [{ category: "asc" }, { name: "asc" }],
            skip: pagination.linesOffset,
            take: pagination.linesLimit,
          })
        : [];

    const canViewCost = hasPermission(
      permissions,
      Permission.VIEW_PRODUCT_COST
    );

    return NextResponse.json({
      snapshot: serializeSnapshot(snapshot, {
        categoryBreakdown,
        lines: lineRows.map(serializeLine),
        categoryBreakdownTotal,
        linesTotal,
        canViewCost,
      }),
      canDelete: userCanDeleteSnapshot(permissions),
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Get snapshot error:", error);
    return NextResponse.json(
      { error: "Failed to load snapshot" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const ctx = await requireTenantSession();
    const permissions = ctx.session.user.permissions ?? [];
    const { id } = await context.params;

    if (!userCanDeleteSnapshot(permissions)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const existing = await prisma.inventorySnapshot.findFirst({
      where: { id, organizationId: ctx.organizationId },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });
    }

    await prisma.inventorySnapshot.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Delete snapshot error:", error);
    return NextResponse.json(
      { error: "Failed to delete snapshot" },
      { status: 500 }
    );
  }
}

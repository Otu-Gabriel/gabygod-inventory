import { NextRequest, NextResponse } from "next/server";
import { Permission, ReportSnapshotType } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  buildLiveInventorySnapshot,
  userCanViewSnapshots,
  type InventorySnapshotCategoryRow,
  type InventorySnapshotLineData,
  type InventorySnapshotSummary,
} from "@/lib/inventory-snapshot";
import { compareInventorySnapshots } from "@/lib/inventory-snapshot-compare";
import { compareCombinedSnapshots } from "@/lib/combined-snapshot-compare";
import type {
  FinancialSnapshotSummary,
  SalesSnapshotSummary,
} from "@/lib/report-snapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type InventorySide = {
  kind: "inventory";
  id: string;
  name: string;
  capturedAt: string;
  isLive: boolean;
  summary: InventorySnapshotSummary;
  categoryBreakdown: InventorySnapshotCategoryRow[];
  lines: InventorySnapshotLineData[];
  includeCost: boolean;
};

type CombinedSide = {
  kind: "combined";
  id: string;
  name: string;
  capturedAt: string;
  periodLabel: string | null;
  includeCost: boolean;
  inventorySummary: InventorySnapshotSummary;
  salesSummary: SalesSnapshotSummary;
  financialSummary: FinancialSnapshotSummary;
};

type LoadedSide = InventorySide | CombinedSide | null;

async function loadSnapshotSide(
  organizationId: string,
  id: string,
  includeCostForLive: boolean
): Promise<LoadedSide> {
  if (id === "live") {
    const live = await buildLiveInventorySnapshot(
      organizationId,
      includeCostForLive
    );
    return {
      kind: "inventory",
      id: "live",
      name: "Current inventory",
      capturedAt: new Date().toISOString(),
      isLive: true,
      summary: live.summary,
      categoryBreakdown: live.categoryBreakdown,
      lines: live.lines,
      includeCost: live.includeCost,
    };
  }

  const snapshot = await prisma.inventorySnapshot.findFirst({
    where: { id, organizationId },
    include: {
      lines: { orderBy: [{ category: "asc" }, { name: "asc" }] },
    },
  });

  if (!snapshot) return null;

  if (snapshot.snapshotType === ReportSnapshotType.COMBINED) {
    return {
      kind: "combined",
      id: snapshot.id,
      name: snapshot.name,
      capturedAt: snapshot.capturedAt.toISOString(),
      periodLabel: snapshot.periodLabel,
      includeCost: snapshot.includeCost,
      inventorySummary:
        snapshot.summary as unknown as InventorySnapshotSummary,
      salesSummary: snapshot.salesSummary as unknown as SalesSnapshotSummary,
      financialSummary:
        snapshot.financialSummary as unknown as FinancialSnapshotSummary,
    };
  }

  return {
    kind: "inventory",
    id: snapshot.id,
    name: snapshot.name,
    capturedAt: snapshot.capturedAt.toISOString(),
    isLive: false,
    summary: snapshot.summary as unknown as InventorySnapshotSummary,
    categoryBreakdown:
      snapshot.categoryBreakdown as unknown as InventorySnapshotCategoryRow[],
    lines: snapshot.lines.map(
      (line): InventorySnapshotLineData => ({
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
      })
    ),
    includeCost: snapshot.includeCost,
  };
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    const permissions = ctx.session.user.permissions ?? [];

    if (!userCanViewSnapshots(permissions)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const fromId = searchParams.get("from");
    const toId = searchParams.get("to");

    if (!fromId || !toId) {
      return NextResponse.json(
        { error: "from and to query parameters are required" },
        { status: 400 }
      );
    }

    if (fromId === toId) {
      return NextResponse.json(
        { error: "Choose two different snapshots to compare" },
        { status: 400 }
      );
    }

    const includeCostForLive = hasPermission(
      permissions,
      Permission.VIEW_PRODUCT_COST
    );

    const [from, to] = await Promise.all([
      loadSnapshotSide(ctx.organizationId, fromId, includeCostForLive),
      loadSnapshotSide(ctx.organizationId, toId, includeCostForLive),
    ]);

    if (!from || !to) {
      return NextResponse.json(
        { error: "One or both snapshots were not found" },
        { status: 404 }
      );
    }

    if (from.kind !== to.kind) {
      return NextResponse.json(
        {
          error:
            "Compare snapshots of the same type (business with business, or inventory with inventory).",
        },
        { status: 400 }
      );
    }

    if (from.kind === "combined") {
      if (to.kind !== "combined") {
        return NextResponse.json(
          { error: "Compare business snapshots with another business snapshot." },
          { status: 400 }
        );
      }
      const comparison = compareCombinedSnapshots(from, to);
      return NextResponse.json({
        compareKind: "combined",
        comparison,
        includeCost: from.includeCost || to.includeCost,
      });
    }

    if (to.kind !== "inventory") {
      return NextResponse.json(
        {
          error:
            "Compare inventory snapshots with another inventory snapshot or current stock.",
        },
        { status: 400 }
      );
    }

    const comparison = compareInventorySnapshots(from, to);

    return NextResponse.json({
      compareKind: "inventory",
      comparison,
      includeCost: from.includeCost || to.includeCost,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Compare snapshots error:", error);
    return NextResponse.json(
      { error: "Failed to compare snapshots" },
      { status: 500 }
    );
  }
}

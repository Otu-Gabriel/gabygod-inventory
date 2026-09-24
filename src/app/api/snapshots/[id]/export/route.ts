import { NextRequest, NextResponse } from "next/server";
import { Permission, ReportSnapshotType } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { userCanViewSnapshots } from "@/lib/inventory-snapshot";
import type {
  FinancialSnapshotSummary,
  SalesSnapshotSummary,
} from "@/lib/report-snapshot";
import type { InventorySnapshotSummary } from "@/lib/inventory-snapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

function csvEscape(value: string | number | null | undefined) {
  if (value === null || value === undefined) return '""';
  return `"${String(value).replace(/"/g, '""')}"`;
}

function buildCombinedExportCsv(snapshot: {
  name: string;
  capturedAt: Date;
  periodLabel: string | null;
  includeCost: boolean;
  summary: unknown;
  salesSummary: unknown;
  financialSummary: unknown;
}) {
  const inventory = snapshot.summary as InventorySnapshotSummary;
  const sales = snapshot.salesSummary as SalesSnapshotSummary;
  const financial = snapshot.financialSummary as FinancialSnapshotSummary;
  const rows: string[] = [
    ["Section", "Metric", "Value"].map(csvEscape).join(","),
    ["Meta", "Name", snapshot.name].map(csvEscape).join(","),
    ["Meta", "Captured", snapshot.capturedAt.toISOString()].map(csvEscape).join(","),
    [
      "Meta",
      "Sales period",
      snapshot.periodLabel ?? "",
    ].map(csvEscape).join(","),
    ["Sales", "Total Revenue", sales.totalRevenue].map(csvEscape).join(","),
    ["Sales", "Total Orders", sales.totalOrders].map(csvEscape).join(","),
    ["Sales", "Average Order Value", sales.averageOrderValue].map(csvEscape).join(","),
    ["Sales", "Full Payment Revenue", sales.fullPaymentRevenue ?? ""].map(
      csvEscape
    ).join(","),
    ["Sales", "Installment Revenue", sales.installmentRevenue ?? ""].map(
      csvEscape
    ).join(","),
    ["Sales", "Installment Collected", sales.installmentCollected ?? ""].map(
      csvEscape
    ).join(","),
    [
      "Financial",
      "Total Revenue",
      financial.totalRevenue,
    ].map(csvEscape).join(","),
    [
      "Financial",
      "Sales Revenue",
      financial.fullPaymentRevenue ?? "",
    ].map(csvEscape).join(","),
    [
      "Financial",
      "Total Orders",
      financial.totalOrders ?? sales.totalOrders,
    ].map(csvEscape).join(","),
  ];

  if (snapshot.includeCost && financial.totalCost != null) {
    rows.push(
      ["Financial", "Total Cost", financial.totalCost].map(csvEscape).join(","),
      [
        "Financial",
        "Gross Profit",
        financial.grossProfit ?? "",
      ].map(csvEscape).join(","),
      [
        "Financial",
        "Gross Margin %",
        financial.profitMargin ?? "",
      ].map(csvEscape).join(","),
      [
        "Financial",
        "Expenses",
        financial.totalExpenses ?? "",
      ].map(csvEscape).join(","),
      [
        "Financial",
        "Net Profit",
        financial.netProfit ?? "",
      ].map(csvEscape).join(","),
      [
        "Financial",
        "Net Margin %",
        financial.netMargin ?? "",
      ].map(csvEscape).join(",")
    );
  }

  if (financial.installmentStats) {
    rows.push(
      [
        "Financial",
        "Installment Contracts",
        financial.installmentStats.installmentCount,
      ].map(csvEscape).join(","),
      [
        "Financial",
        "Installment Contract Value",
        financial.installmentStats.totalInstallmentAmount,
      ].map(csvEscape).join(","),
      [
        "Financial",
        "Amount Collected",
        financial.installmentStats.totalInstallmentPaid,
      ].map(csvEscape).join(","),
      [
        "Financial",
        "Amount Receivable",
        financial.installmentStats.totalInstallmentOutstanding,
      ].map(csvEscape).join(",")
    );
  }

  rows.push(
    ["Inventory", "Total Products", inventory.totalProducts].map(csvEscape).join(","),
    ["Inventory", "Stock on Hand", inventory.totalStockOnHand].map(csvEscape).join(","),
    [
      "Inventory",
      "Stock on Hand Value",
      inventory.totalStockValue,
    ].map(csvEscape).join(","),
    ["Inventory", "In Stock", inventory.inStockCount].map(csvEscape).join(","),
    ["Inventory", "Low Stock", inventory.lowStockCount].map(csvEscape).join(","),
    [
      "Inventory",
      "Out of Stock",
      inventory.outOfStockCount,
    ].map(csvEscape).join(",")
  );

  if (snapshot.includeCost && inventory.totalStockCost != null) {
    rows.push(
      [
        "Inventory",
        "Stock on Hand Cost",
        inventory.totalStockCost,
      ].map(csvEscape).join(","),
      [
        "Inventory",
        "Stock on Hand Profit",
        inventory.totalStockProfit ?? "",
      ].map(csvEscape).join(",")
    );
  }

  return rows.join("\n");
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const ctx = await requireTenantSession();
    const permissions = ctx.session.user.permissions ?? [];
    const { id } = await context.params;

    if (
      !userCanViewSnapshots(permissions) ||
      !hasPermission(permissions, Permission.EXPORT_REPORTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const snapshot = await prisma.inventorySnapshot.findFirst({
      where: { id, organizationId: ctx.organizationId },
      include: {
        lines: { orderBy: [{ category: "asc" }, { name: "asc" }] },
      },
    });

    if (!snapshot) {
      return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });
    }

    const safeName = snapshot.name.replace(/[^\w\-]+/g, "-").slice(0, 40);
    const dateStamp = snapshot.capturedAt.toISOString().slice(0, 10);

    const includeCost =
      snapshot.includeCost &&
      hasPermission(permissions, Permission.VIEW_PRODUCT_COST);

    if (snapshot.snapshotType === ReportSnapshotType.COMBINED) {
      const csv = buildCombinedExportCsv({ ...snapshot, includeCost });
      const filename = `business-snapshot-${safeName}-${dateStamp}.csv`;

      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    const headers = [
      "Product Name",
      "SKU",
      "Category",
      "Brand",
      "Stock",
      "Min Stock",
      "Unit",
      "Price",
      ...(includeCost ? (["Cost"] as const) : []),
      "Stock Value",
      ...(includeCost ? (["Stock Cost"] as const) : []),
      "Status",
    ];

    const rows = snapshot.lines.map((line) => {
      const base: Array<string | number> = [
        line.name,
        line.sku,
        line.category,
        line.brandName ?? "",
        line.stock,
        line.minStock,
        line.unit,
        line.price,
      ];
      if (includeCost) base.push(line.cost ?? "");
      base.push(line.stockValue);
      if (includeCost) base.push(line.stockCost ?? "");
      base.push(line.status.replaceAll("_", " "));
      return base.map(csvEscape).join(",");
    });

    const csv = [headers.map(csvEscape).join(","), ...rows].join("\n");
    const filename = `snapshot-${safeName}-${dateStamp}.csv`;

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Export snapshot error:", error);
    return NextResponse.json(
      { error: "Failed to export snapshot" },
      { status: 500 }
    );
  }
}


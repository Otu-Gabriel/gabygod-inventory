import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { requireLimit } from "@/lib/entitlements";
import {
  parseReportDateRange,
  fetchSalesForReport,
} from "@/lib/report-snapshot";
import { getLiveFinancialReport } from "@/lib/report-live-queries";
import { resolveBranchScope } from "@/lib/branch";
import { mergeProductsWithBranch } from "@/lib/branch-inventory";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function convertToCSV(data: any[], headers: string[]): string {
  const rows = data.map((row) =>
    headers.map((header) => {
      const value = row[header];
      if (value === null || value === undefined) return "";
      if (typeof value === "object") return JSON.stringify(value);
      return String(value).replace(/"/g, '""');
    })
  );

  const csvContent = [
    headers.map((h) => `"${h}"`).join(","),
    ...rows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
  ].join("\n");

  return csvContent;
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.EXPORT_REPORTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const branchScope = await resolveBranchScope({
      organizationId: orgId,
      userId: ctx.userId,
      role: ctx.userRole,
      permissions: ctx.userPermissions,
      request,
      allowConsolidated: true,
    });
    const reportBranchId =
      branchScope.mode === "branch" ? branchScope.branchId : null;

    await requireLimit(orgId, "exports");
    const canViewProductCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );
    const canViewExpenses = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_EXPENSES
    );

    const { searchParams } = new URL(request.url);
    const reportType = searchParams.get("type") || "sales";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const range = parseReportDateRange(startDate, endDate);

    let csvContent = "";
    let filename = "";

    switch (reportType) {
      case "sales": {
        const sales = await fetchSalesForReport(orgId, range, reportBranchId);

        const exportData = sales.flatMap((sale) => {
          const catalogSum = sale.items.reduce(
            (sum, item) => sum + item.subtotal,
            0
          );
          return sale.items.map((item) => ({
            Branch: sale.branch?.name ?? "",
            "Sale Number": sale.saleNumber,
            "Sale Date": sale.saleDate.toISOString().split("T")[0],
            "Customer Name": sale.customerName,
            "Customer Email": sale.customerEmail || "",
            "Customer Phone": sale.customerPhone || "",
            "Product Name": item.product.name,
            "Product SKU": item.product.sku,
            Category:
              item.product.categoryRecord?.name || item.product.category,
            Quantity: item.quantity,
            "Unit Price": item.price,
            Discount: item.discount,
            Subtotal:
              catalogSum > 0
                ? (item.subtotal * sale.totalAmount) / catalogSum
                : item.subtotal,
            "Total Amount": sale.totalAmount,
            "Payment Method": sale.paymentMethod || "",
            Status: sale.status,
            "Sales Person": sale.user.name,
            "Sales Person Email": sale.user.email,
          }));
        });

        csvContent = convertToCSV(exportData, [
          "Branch",
          "Sale Number",
          "Sale Date",
          "Customer Name",
          "Customer Email",
          "Customer Phone",
          "Product Name",
          "Product SKU",
          "Category",
          "Quantity",
          "Unit Price",
          "Discount",
          "Subtotal",
          "Total Amount",
          "Payment Method",
          "Status",
          "Sales Person",
          "Sales Person Email",
        ]);
        filename = `sales-report-${new Date().toISOString().split("T")[0]}.csv`;
        break;
      }

      case "inventory": {
        let products = await prisma.product.findMany({
          where: { organizationId: orgId },
          include: {
            brand: {
              select: {
                name: true,
              },
            },
            categoryRecord: {
              select: { name: true },
            },
          },
        });

        if (reportBranchId) {
          products = await mergeProductsWithBranch(reportBranchId, products);
        }

        const exportData = products.map((product) => ({
          "Product Name": product.name,
          SKU: product.sku,
          Category: product.categoryRecord?.name || product.category,
          Brand: product.brand?.name || "",
          Price: product.price,
          ...(canViewProductCost ? { Cost: product.cost ?? 0 } : {}),
          Stock: product.stock,
          "Min Stock": product.minStock,
          Unit: product.unit,
          "Stock Value": product.price * product.stock,
          Status:
            product.stock === 0
              ? "Out of Stock"
              : product.stock <= product.minStock
                ? "Low Stock"
                : "In Stock",
        }));

        const headers = [
          "Product Name",
          "SKU",
          "Category",
          "Brand",
          "Price",
          ...(canViewProductCost ? (["Cost"] as const) : []),
          "Stock",
          "Min Stock",
          "Unit",
          "Stock Value",
          "Status",
        ];
        csvContent = convertToCSV(exportData, headers);
        filename = `inventory-report-${new Date().toISOString().split("T")[0]}.csv`;
        break;
      }

      case "employees": {
        const employees = await prisma.employee.findMany({
          where: { organizationId: orgId },
          include: {
            createdBy: {
              select: {
                name: true,
              },
            },
          },
        });

        const exportData = employees.map((employee) => ({
          Name: employee.name,
          Email: employee.email,
          Phone: employee.phone || "",
          Position: employee.position,
          Department: employee.department || "",
          Status: employee.status,
          "Hire Date": employee.hireDate.toISOString().split("T")[0],
          Salary: employee.salary || 0,
          Address: employee.address || "",
        }));

        csvContent = convertToCSV(exportData, [
          "Name",
          "Email",
          "Phone",
          "Position",
          "Department",
          "Status",
          "Hire Date",
          "Salary",
          "Address",
        ]);
        filename = `employees-report-${new Date().toISOString().split("T")[0]}.csv`;
        break;
      }

      case "financial": {
        const report = await getLiveFinancialReport(
          orgId,
          range,
          canViewProductCost,
          canViewExpenses,
          reportBranchId
        );
        const showExpenses = canViewProductCost && canViewExpenses;

        const exportDataFull = report.monthlyBreakdown.map((row) => ({
          Month: row.month,
          Revenue: row.revenue,
          ...(canViewProductCost
            ? {
                Cost: row.cost ?? 0,
                "Gross Profit": row.profit ?? 0,
                "Gross Margin":
                  row.margin != null ? row.margin.toFixed(2) : "0.00",
              }
            : {}),
          ...(showExpenses
            ? {
                Expenses: row.expenses ?? 0,
                "Net Profit": row.netProfit ?? 0,
                "Net Margin":
                  row.netMargin != null ? row.netMargin.toFixed(2) : "0.00",
              }
            : {}),
        }));

        csvContent = convertToCSV(exportDataFull, [
          "Month",
          "Revenue",
          ...(canViewProductCost
            ? (["Cost", "Gross Profit", "Gross Margin"] as const)
            : []),
          ...(showExpenses
            ? (["Expenses", "Net Profit", "Net Margin"] as const)
            : []),
        ]);
        filename = `financial-report-${new Date().toISOString().split("T")[0]}.csv`;
        break;
      }

      default:
        return NextResponse.json({ error: "Invalid report type" }, { status: 400 });
    }

    return new NextResponse(csvContent, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error exporting report:", error);
    return NextResponse.json(
      { error: "Failed to export report" },
      { status: 500 }
    );
  }
}
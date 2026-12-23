import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import {
  computeLineCOGS,
  getBaseQuantity,
  getProductUnitPrice,
  normalizeSaleUnit,
} from "@/lib/product-variations";
import { resolveSaleLinePricing } from "@/lib/sale-form-calculations";
import {
  parseSalePaymentsInput,
  salePaymentsMatchDue,
  summarizeSalePaymentMethod,
} from "@/lib/sale-payments";
import { redactSaleForClient } from "@/lib/product-cost-access";
import {
  syncInstallmentPlanWithCatalogTotal,
  InstallmentPlanSyncError,
  saleStatusDeductsStock,
} from "@/lib/installment-plan-sync";
import { roundMoney } from "@/lib/utils";
import {
  ensureOrganizationBranches,
  syncProductStockFromBranches,
} from "@/lib/branch-bootstrap";
import {
  assertItemsAvailableOnBranch,
  deductItemsFromBranchStock,
  quantityByProductId,
  resolveSaleBranchId,
  restoreItemsToBranchStock,
  syncCatalogStockForProducts,
} from "@/lib/branch-sale-stock";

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
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_SALES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const canViewCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );

    const sale = await prisma.sale.findFirst({ where: { id: id, organizationId: orgId },
      include: {
        items: {
          include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    sku: true,
                    cost: true,
                    stock: true,
                    minStock: true,
                    price: true,
                    unit: true,
                    variations: true,
                    category: true,
                    brandId: true,
                    imageUrl: true,
                    baseUnit: true,
                  },
                },
          },
        },
        user: {
          select: {
            name: true,
          },
        },
        branch: { select: { id: true, name: true } },
        installmentPlan: {
          select: {
            id: true,
            catalogTotal: true,
            pricingAdjustment: true,
            adjustmentValue: true,
            adjustmentAmount: true,
            totalAmount: true,
            downPayment: true,
            remainingAmount: true,
            numberOfInstallments: true,
            installmentAmount: true,
            frequency: true,
            startDate: true,
            status: true,
          },
        },
        payments: {
          orderBy: { sortOrder: "asc" },
        },
      },
    });

    if (!sale) {
      return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    }

    return NextResponse.json(
      redactSaleForClient(sale as unknown as Record<string, unknown>, canViewCost)
    );
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching sale:", error);
    return NextResponse.json(
      { error: "Failed to fetch sale" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.EDIT_SALES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }


    const orgId = ctx.organizationId;
    const canViewCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );

    // Get existing sale with items
    const existingSale = await prisma.sale.findFirst({ where: { id: id, organizationId: orgId },
      include: {
        items: {
          include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    sku: true,
                    cost: true,
                    stock: true,
                    minStock: true,
                    price: true,
                    unit: true,
                    variations: true,
                    category: true,
                    brandId: true,
                    imageUrl: true,
                    baseUnit: true,
                  },
                },
          },
        },
        installmentPlan: {
          include: {
            payments: true,
          },
        },
      },
    });

    if (!existingSale) {
      return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    }

    const saleBranchId = await resolveSaleBranchId(
      orgId,
      existingSale.branchId
    );

    const body = await request.json();
    const {
      customerName,
      customerEmail,
      customerPhone,
      status,
      paymentMethod,
      payments: paymentsInput,
      notes,
      items,
    } = body;

    const oldStatus = existingSale.status;
    const newStatus = status || oldStatus;

    const persistPayments = async (saleTotal: number) => {
      const parsedPayments = parseSalePaymentsInput(paymentsInput);
      const rows =
        parsedPayments && parsedPayments.length > 0
          ? parsedPayments
          : [
              {
                method:
                  typeof paymentMethod === "string" && paymentMethod !== "split"
                    ? paymentMethod
                    : existingSale.paymentMethod || "cash",
                amount: saleTotal,
              },
            ].filter((row) => row.amount > 0);
      if (
        (newStatus === "completed" || newStatus === "installment") &&
        saleTotal > 0 &&
        !salePaymentsMatchDue(rows, saleTotal)
      ) {
        return { error: "Payment amounts must add up to the sale total" };
      }
      await prisma.salePayment.deleteMany({ where: { saleId: id } });
      if (rows.length > 0) {
        await prisma.salePayment.createMany({
          data: rows.map((payment, index) => ({
            saleId: id,
            method: payment.method,
            amount: payment.amount,
            sortOrder: index,
          })),
        });
      }
      return { paymentMethod: summarizeSalePaymentMethod(rows) };
    };

    // If items are provided, update them
    if (items && Array.isArray(items)) {
      // Calculate catalog total from line items
      let catalogTotal = 0;
      const saleItems = [];

      for (const item of items) {
        const product = await prisma.product.findFirst({ where: { id: item.productId, organizationId: orgId },
        });

        if (!product) {
          return NextResponse.json(
            { error: `Product ${item.productId} not found` },
            { status: 404 }
          );
        }

        const saleUnit = normalizeSaleUnit(item.saleUnit);
        const baseQuantity = getBaseQuantity(product, item.quantity, saleUnit);
        const catalogUnitPrice = getProductUnitPrice(product, saleUnit);
        const pricing = resolveSaleLinePricing(
          catalogUnitPrice,
          item.quantity,
          item.unitPrice,
          item.discount
        );
        const itemDiscount = pricing.discount;
        const unitPrice = pricing.unitPrice;
        const subtotal = pricing.subtotal;
        catalogTotal += subtotal;

        const { unitCost, lineCOGS } = computeLineCOGS(product, item.quantity, saleUnit);

        saleItems.push({
          productId: item.productId,
          quantity: item.quantity,
          baseQuantity,
          saleUnit,
          price: unitPrice,
          subtotal,
          discount: itemDiscount,
          unitCost,
          lineCOGS,
        });
      }

      const oldDeductsStock = saleStatusDeductsStock(oldStatus);
      const newDeductsStock = saleStatusDeductsStock(newStatus);

      if (newDeductsStock) {
        const credit = oldDeductsStock
          ? quantityByProductId(existingSale.items)
          : new Map<string, number>();
        const stockCheck = await assertItemsAvailableOnBranch(
          saleBranchId,
          saleItems,
          credit
        );
        if (!stockCheck.ok) {
          return NextResponse.json({ error: stockCheck.message }, { status: 400 });
        }
      }

      let saleTotalAmount = catalogTotal;
      if (existingSale.installmentPlan) {
        const synced = await syncInstallmentPlanWithCatalogTotal(
          existingSale.installmentPlan,
          catalogTotal
        );
        saleTotalAmount = synced.finalTotal;
      }

      const paymentResult = await persistPayments(saleTotalAmount);
      if ("error" in paymentResult && paymentResult.error) {
        return NextResponse.json(
          { error: paymentResult.error },
          { status: 400 }
        );
      }

      const touchedProducts = new Set<string>();
      if (oldDeductsStock) {
        const restored = await restoreItemsToBranchStock(
          saleBranchId,
          existingSale.items
        );
        restored.forEach((id) => touchedProducts.add(id));
      }

      await prisma.saleItem.deleteMany({
        where: { saleId: id },
      });

      if (newDeductsStock) {
        const deduct = await deductItemsFromBranchStock(saleBranchId, saleItems);
        if (!deduct.ok) {
          return NextResponse.json(
            {
              error: `Insufficient stock for ${deduct.productName}. Available: ${deduct.available}, Required: ${deduct.required}`,
            },
            { status: 400 }
          );
        }
        saleItems.forEach((item) => touchedProducts.add(item.productId));
      }

      await syncCatalogStockForProducts(touchedProducts);

      // Update sale with new items
      const sale = await prisma.sale.update({ where: { id: id },
        data: {
          customerName: customerName || existingSale.customerName,
          customerEmail: customerEmail ?? existingSale.customerEmail,
          customerPhone: customerPhone ?? existingSale.customerPhone,
          status: newStatus,
          paymentMethod:
            paymentResult.paymentMethod ?? existingSale.paymentMethod,
          notes: notes ?? existingSale.notes,
          totalAmount: saleTotalAmount,
          items: {
            create: saleItems,
          },
        },
        include: {
          items: {
            include: {
              product: true,
            },
          },
          payments: {
            orderBy: { sortOrder: "asc" },
          },
          user: {
            select: {
              name: true,
              email: true,
            },
          },
          installmentPlan: {
            include: {
              payments: {
                orderBy: { installmentNumber: "asc" },
              },
            },
          },
        },
      });

      // Log audit
      const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx), {
        branchId: existingSale.branchId,
      });
      const changes: Record<string, any> = {};
      if (oldStatus !== newStatus) changes.status = { from: oldStatus, to: newStatus };
      if (customerName && customerName !== existingSale.customerName) changes.customerName = { from: existingSale.customerName, to: customerName };
      await auditLogger.saleUpdated(
        ctx.userId,
        sale.id,
        sale.saleNumber,
        changes,
        metadata
      );

      return NextResponse.json(
        redactSaleForClient(sale as unknown as Record<string, unknown>, canViewCost)
      );
    } else {
      // Update sale without changing items - handle status-driven stock changes
      const oldDeductsStock = saleStatusDeductsStock(oldStatus);
      const newDeductsStock = saleStatusDeductsStock(newStatus);

      const statusTouched = new Set<string>();
      if (oldDeductsStock && !newDeductsStock) {
        const restored = await restoreItemsToBranchStock(
          saleBranchId,
          existingSale.items
        );
        restored.forEach((id) => statusTouched.add(id));
      }

      if (!oldDeductsStock && newDeductsStock) {
        const stockCheck = await assertItemsAvailableOnBranch(
          saleBranchId,
          existingSale.items,
          new Map()
        );
        if (!stockCheck.ok) {
          return NextResponse.json({ error: stockCheck.message }, { status: 400 });
        }
        const deduct = await deductItemsFromBranchStock(
          saleBranchId,
          existingSale.items
        );
        if (!deduct.ok) {
          return NextResponse.json(
            {
              error: `Insufficient stock for ${deduct.productName}. Available: ${deduct.available}, Required: ${deduct.required}`,
            },
            { status: 400 }
          );
        }
        existingSale.items.forEach((item) => statusTouched.add(item.productId));
      }

      if (statusTouched.size > 0) {
        await syncCatalogStockForProducts(statusTouched);
      }

      // Update sale without changing items
      const paymentResult = await persistPayments(existingSale.totalAmount);
      if ("error" in paymentResult && paymentResult.error) {
        return NextResponse.json(
          { error: paymentResult.error },
          { status: 400 }
        );
      }

      const sale = await prisma.sale.update({ where: { id: id },
        data: {
          customerName: customerName || existingSale.customerName,
          customerEmail: customerEmail ?? existingSale.customerEmail,
          customerPhone: customerPhone ?? existingSale.customerPhone,
          status: newStatus,
          paymentMethod:
            paymentResult.paymentMethod ?? existingSale.paymentMethod,
          notes: notes ?? existingSale.notes,
        },
        include: {
          items: {
            include: {
              product: true,
            },
          },
          user: {
            select: {
              name: true,
              email: true,
            },
          },
          payments: {
            orderBy: { sortOrder: "asc" },
          },
          installmentPlan: {
            include: {
              payments: {
                orderBy: { installmentNumber: "asc" },
              },
            },
          },
        },
      });

      // Log audit
      const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx), {
        branchId: existingSale.branchId,
      });
      const changes: Record<string, any> = {};
      if (oldStatus !== newStatus) changes.status = { from: oldStatus, to: newStatus };
      await auditLogger.saleUpdated(
        ctx.userId,
        sale.id,
        sale.saleNumber,
        changes,
        metadata
      );

      return NextResponse.json(
        redactSaleForClient(sale as unknown as Record<string, unknown>, canViewCost)
      );
    }
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof InstallmentPlanSyncError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error updating sale:", error);
    return NextResponse.json(
      { error: "Failed to update sale" },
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
      !hasPermission(ctx.session.user.permissions, Permission.DELETE_SALES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const sale = await prisma.sale.findFirst({
      where: { id: id, organizationId: orgId },
      include: { items: true },
    });

    if (!sale) {
      return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    }

    const stockRestored = saleStatusDeductsStock(sale.status);
    const fallbackBranch = sale.branchId
      ? null
      : await ensureOrganizationBranches(orgId);
    const branchId = sale.branchId ?? fallbackBranch!.id;

    await prisma.$transaction(async (tx) => {
      if (stockRestored) {
        for (const item of sale.items) {
          const qty = item.baseQuantity || item.quantity;
          if (qty <= 0) continue;
          await tx.branchProduct.upsert({
            where: {
              branchId_productId: {
                branchId,
                productId: item.productId,
              },
            },
            create: {
              branchId,
              productId: item.productId,
              stock: qty,
              minStock: 0,
            },
            update: {
              stock: { increment: qty },
            },
          });
        }
      }

      await tx.sale.delete({ where: { id: id } });
    });

    if (stockRestored) {
      for (const item of sale.items) {
        await syncProductStockFromBranches(item.productId);
      }
    }

    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx), {
      branchId: sale.branchId ?? branchId,
    });
    await auditLogger.saleDeleted(
      ctx.userId,
      sale.id,
      sale.saleNumber,
      metadata
    );

    return NextResponse.json({
      message: stockRestored
        ? "Sale deleted successfully. Stock returned to inventory."
        : "Sale deleted successfully",
      stockRestored,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error deleting sale:", error);
    return NextResponse.json(
      { error: "Failed to delete sale" },
      { status: 500 }
    );
  }
}


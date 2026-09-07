import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { auditLogger, getRequestMetadata } from "@/lib/audit";
import {
  computeLineCOGS,
  getBaseQuantity,
  getProductUnitPrice,
  normalizeSaleUnit,
} from "@/lib/product-variations";
import { redactSaleForClient } from "@/lib/product-cost-access";
import {
  syncInstallmentPlanWithCatalogTotal,
  InstallmentPlanSyncError,
  saleStatusDeductsStock,
} from "@/lib/installment-plan-sync";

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
            product: true,
          },
        },
        user: {
          select: {
            name: true,
            email: true,
          },
        },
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
            product: true,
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

    const body = await request.json();
    const {
      customerName,
      customerEmail,
      customerPhone,
      status,
      paymentMethod,
      notes,
      items,
    } = body;

    const oldStatus = existingSale.status;
    const newStatus = status || oldStatus;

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
        const itemDiscount = item.discount || 0;
        const unitPrice = getProductUnitPrice(product, saleUnit);
        const subtotal = unitPrice * item.quantity - itemDiscount;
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
        for (const newItem of saleItems) {
          const product = await prisma.product.findFirst({ where: { id: newItem.productId, organizationId: orgId },
          });
          if (product && product.stock < (newItem.baseQuantity || newItem.quantity)) {
            return NextResponse.json(
              {
                error: `Insufficient stock for ${product.name}. Available: ${product.stock}, Required: ${newItem.baseQuantity || newItem.quantity}`,
              },
              { status: 400 }
            );
          }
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

      if (oldDeductsStock) {
        for (const oldItem of existingSale.items) {
          await prisma.product.update({
            where: { id: oldItem.productId },
            data: {
              stock: {
                increment: oldItem.baseQuantity || oldItem.quantity,
              },
            },
          });
        }
      }

      await prisma.saleItem.deleteMany({
        where: { saleId: id },
      });

      if (newDeductsStock) {
        for (const newItem of saleItems) {
          await prisma.product.update({
            where: { id: newItem.productId },
            data: {
              stock: {
                decrement: newItem.baseQuantity || newItem.quantity,
              },
            },
          });
        }
      }

      // Update sale with new items
      const sale = await prisma.sale.update({ where: { id: id },
        data: {
          customerName: customerName || existingSale.customerName,
          customerEmail: customerEmail ?? existingSale.customerEmail,
          customerPhone: customerPhone ?? existingSale.customerPhone,
          status: newStatus,
          paymentMethod: paymentMethod ?? existingSale.paymentMethod,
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
      const metadata = getRequestMetadata(request);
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

      if (oldDeductsStock && !newDeductsStock) {
        for (const item of existingSale.items) {
          await prisma.product.update({
            where: { id: item.productId },
            data: {
              stock: {
                increment: item.baseQuantity || item.quantity,
              },
            },
          });
        }
      }

      if (!oldDeductsStock && newDeductsStock) {
        for (const item of existingSale.items) {
          const product = await prisma.product.findFirst({ where: { id: item.productId, organizationId: orgId },
          });
          if (product && product.stock < (item.baseQuantity || item.quantity)) {
            return NextResponse.json(
              {
                error: `Insufficient stock for ${product.name}. Available: ${product.stock}, Required: ${item.baseQuantity || item.quantity}`,
              },
              { status: 400 }
            );
          }
        }

        for (const item of existingSale.items) {
          await prisma.product.update({
            where: { id: item.productId },
            data: {
              stock: {
                decrement: item.baseQuantity || item.quantity,
              },
            },
          });
        }
      }

      // Update sale without changing items
      const sale = await prisma.sale.update({ where: { id: id },
        data: {
          customerName: customerName || existingSale.customerName,
          customerEmail: customerEmail ?? existingSale.customerEmail,
          customerPhone: customerPhone ?? existingSale.customerPhone,
          status: newStatus,
          paymentMethod: paymentMethod ?? existingSale.paymentMethod,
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
      const metadata = getRequestMetadata(request);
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

    // Get sale data before deletion for audit
    const sale = await prisma.sale.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!sale) {
      return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    }

    await prisma.sale.delete({ where: { id: id },
    });

    // Log audit
    const metadata = getRequestMetadata(request);
    await auditLogger.saleDeleted(
      ctx.userId,
      sale.id,
      sale.saleNumber,
      metadata
    );

    return NextResponse.json({ message: "Sale deleted successfully" });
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


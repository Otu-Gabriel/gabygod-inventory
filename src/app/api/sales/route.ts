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
import {
  computeTotalCollected,
  saleStatusDeductsStock,
} from "@/lib/installment-plan-sync";
import { parsePageLimit } from "@/lib/api-pagination";
import { redactSaleForClient } from "@/lib/product-cost-access";
import { checkLimit } from "@/lib/entitlements";
import { allocateNextSaleNumber } from "@/lib/sale-number";
import { roundMoney } from "@/lib/utils";
import {
  computeInstallmentPricing,
  parseInstallmentPricingAdjustment,
} from "@/lib/installment-pricing";
import { buildInstallmentPaymentSchedule } from "@/lib/installment-plan-schedule";
import { resolveBranchScope, resolveOperationalBranchId } from "@/lib/branch";
import { getBranchMergedProduct } from "@/lib/branch-inventory";
import { syncProductStockFromBranches } from "@/lib/branch-bootstrap";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_SALES)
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

    const canViewCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );
    const canViewInstallments = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_INSTALLMENTS
    );

    const searchParams = request.nextUrl.searchParams;
    const { page, limit, skip } = parsePageLimit(searchParams);
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "";
    const productId = searchParams.get("productId") || "";
    const locateId = searchParams.get("locateId") || "";

    const where: any = {
      organizationId: orgId,
      ...(reportBranchId ? { branchId: reportBranchId } : {}),
    };

    if (search) {
      where.OR = [
        { customerName: { contains: search, mode: "insensitive" as any } },
        { saleNumber: { contains: search, mode: "insensitive" as any } },
        { customerEmail: { contains: search, mode: "insensitive" as any } },
        { customerPhone: { contains: search, mode: "insensitive" as any } },
      ];
    }

    if (status) {
      where.status = status;
    }

    if (productId) {
      where.items = {
        some: {
          productId: productId,
        },
      };
    }

    const salesListOrderBy = [
      { saleDate: "desc" as const },
      { id: "desc" as const },
    ];

    if (locateId) {
      const target = await prisma.sale.findFirst({
        where: { ...where, id: locateId },
        select: { id: true, saleDate: true },
      });

      if (!target) {
        return NextResponse.json({ found: false, page: 1 });
      }

      const preceding = await prisma.sale.count({
        where: {
          AND: [
            where,
            {
              OR: [
                { saleDate: { gt: target.saleDate } },
                {
                  saleDate: target.saleDate,
                  id: { gt: target.id },
                },
              ],
            },
          ],
        },
      });

      return NextResponse.json({
        found: true,
        page: Math.floor(preceding / limit) + 1,
      });
    }

    const [sales, total] = await Promise.all([
      prisma.sale.findMany({
        where,
        skip,
        take: limit,
        orderBy: salesListOrderBy,
        include: {
          items: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  sku: true,
                  cost: true,
                  variations: true,
                },
              },
            },
          },
          payments: {
            orderBy: { sortOrder: "asc" },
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
              payments: {
                select: { paidAmount: true },
              },
            },
          },
        },
      }),
      prisma.sale.count({ where }),
    ]);

    return NextResponse.json({
      branchScope,
      branchId: reportBranchId ?? "all",
      sales: sales.map((s) => {
        const plan = s.installmentPlan;
        let installmentPlan: Record<string, unknown> | null = null;
        if (plan) {
          const { payments, ...planRest } = plan;
          if (canViewInstallments) {
            const collected = computeTotalCollected(plan, payments);
            installmentPlan = {
              ...planRest,
              collected,
              remaining: roundMoney(Math.max(0, plan.totalAmount - collected)),
            };
          } else {
            installmentPlan = planRest;
          }
        }

        return redactSaleForClient(
          {
            ...(s as unknown as Record<string, unknown>),
            installmentPlan,
          },
          canViewCost
        );
      }),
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
    console.error("Error fetching sales:", error);
    return NextResponse.json(
      { error: "Failed to fetch sales" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.CREATE_SALES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;
    const branchId = await resolveOperationalBranchId({
      organizationId: orgId,
      userId: ctx.userId,
      role: ctx.userRole,
      permissions: ctx.userPermissions,
      request,
    });

    const canViewCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );

    // Verify the user exists in the database
    const userExists = await prisma.user.findFirst({ where: { id: ctx.userId, organizationId: orgId },
      select: { id: true },
    });

    if (!userExists) {
      console.error(
        `User ID ${ctx.userId} from session does not exist in database`
      );
      return NextResponse.json(
        {
          error:
            "Your session is invalid. Please log out and log back in.",
          code: "INVALID_SESSION",
        },
        { status: 401 }
      );
    }

    const body = await request.json();
    const {
      customerId,
      customerName,
      customerEmail,
      customerPhone,
      items,
      status: requestedStatus = "completed",
      paymentMethod = "cash",
      payments: paymentsInput,
      notes,
      installmentPlan, // { downPayment, numberOfInstallments, frequency, startDate }
    } = body;

    if ((!customerId && !customerName) || !items || items.length === 0) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    let status =
      typeof requestedStatus === "string" && requestedStatus.trim()
        ? requestedStatus
        : "completed";

    // Find or create customer - MANDATORY when customerName is provided
    let customerIdToUse: string | null = null;
    let finalCustomerName = customerName;

    if (customerId) {
      // Verify customer exists
      const customer = await prisma.customer.findFirst({ where: { id: customerId, organizationId: orgId },
      });
      if (!customer) {
        return NextResponse.json(
          { error: "Customer not found" },
          { status: 404 }
        );
      }
      customerIdToUse = customerId;
    } else if (customerName) {
      // Trim and validate customer name
      const trimmedName = customerName.trim();
      if (!trimmedName || trimmedName.length === 0) {
        return NextResponse.json(
          { error: "Customer name cannot be empty" },
          { status: 400 }
        );
      }

      // Try to find existing customer by name, email, or phone
      const existingCustomer = await prisma.customer.findFirst({
        where: {
          organizationId: orgId,
          OR: [
            { name: { equals: trimmedName, mode: "insensitive" } },
            ...(customerEmail ? [{ email: customerEmail.trim() }] : []),
            ...(customerPhone ? [{ phone: customerPhone.trim() }] : []),
          ],
        },
      });

      if (existingCustomer) {
        customerIdToUse = existingCustomer.id;
        // Update customer info if we have more details
        try {
          const updateData: any = {};
          if (customerEmail && !existingCustomer.email) {
            updateData.email = customerEmail;
          }
          if (customerPhone && !existingCustomer.phone) {
            updateData.phone = customerPhone;
          }
          if (Object.keys(updateData).length > 0) {
            await prisma.customer.update({
              where: { id: existingCustomer.id },
              data: updateData,
            });
          }
        } catch (updateError: any) {
          console.error("Error updating customer info:", updateError);
          // Continue even if update fails - customer exists and is linked
        }
      } else {
        // Create new customer - MANDATORY
        try {
          const newCustomer = await prisma.customer.create({
            data: {
        organizationId: orgId,
              name: trimmedName,
              email: customerEmail?.trim() || null,
              phone: customerPhone?.trim() || null,
              status: "active",
            },
          });
          customerIdToUse = newCustomer.id;

          // Log audit for customer creation
          const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
          try {
            await auditLogger.customerCreated(
              ctx.userId,
              newCustomer.id,
              newCustomer.name,
              metadata
            );
          } catch (auditError) {
            // Don't fail sale creation if audit logging fails
            console.error("Error logging customer creation audit:", auditError);
          }
        } catch (createError: any) {
          console.error("Error creating customer:", createError);
          // Return error - customer creation is mandatory
          return NextResponse.json(
            {
              error: "Failed to create customer",
              details: createError.message || "Unknown error occurred",
            },
            { status: 500 }
          );
        }
      }
    } else {
      // No customerId and no customerName - this should not happen due to validation above
      return NextResponse.json(
        { error: "Customer information is required" },
        { status: 400 }
      );
    }

    // Calculate catalog total from line items
    let catalogTotal = 0;
    const saleItems: Array<{
      productId: string;
      quantity: number;
      baseQuantity: number;
      saleUnit: string;
      price: number;
      subtotal: number;
      discount: number;
      unitCost: number;
      lineCOGS: number;
    }> = [];

    const uniqueProductIds: string[] = Array.from(
      new Set(
        items.map((item: { productId: string }) => item.productId as string)
      )
    );
    const products = await prisma.product.findMany({
      where: { organizationId: orgId, id: { in: uniqueProductIds } },
    });
    const productById = new Map(products.map((p) => [p.id, p]));

    for (const item of items) {
      const catalogProduct = productById.get(item.productId);

      if (!catalogProduct) {
        return NextResponse.json(
          { error: `Product ${item.productId} not found` },
          { status: 404 }
        );
      }

      const product = await getBranchMergedProduct(branchId, catalogProduct);

      const saleUnit = normalizeSaleUnit(item.saleUnit);
      const baseQuantity = getBaseQuantity(product, item.quantity, saleUnit);
      const willDeductStock =
        saleStatusDeductsStock(status) ||
        Boolean(installmentPlan?.numberOfInstallments > 0);
      if (willDeductStock && product.stock < baseQuantity) {
        return NextResponse.json(
          { error: `Insufficient stock for ${product.name}` },
          { status: 400 }
        );
      }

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

    const hasInstallmentPlan =
      Boolean(installmentPlan) &&
      Number(installmentPlan.numberOfInstallments) > 0;
    if (status === "installment" && !hasInstallmentPlan) {
      return NextResponse.json(
        { error: "Installment sales require a payment plan" },
        { status: 400 }
      );
    }
    if (hasInstallmentPlan) {
      const limit = await checkLimit(orgId, "installments");
      if (!limit.allowed) {
        return NextResponse.json(
          {
            error:
              limit.message ?? "Installments are not available on your plan",
          },
          { status: 403 }
        );
      }
    }
    let installmentPricing = computeInstallmentPricing(catalogTotal, "NONE", 0);
    let totalAmount = catalogTotal;

    if (hasInstallmentPlan) {
      const pricingAdjustment = parseInstallmentPricingAdjustment(
        installmentPlan.pricingAdjustment
      );
      const adjustmentValue = Number(installmentPlan.adjustmentValue ?? 0);
      installmentPricing = computeInstallmentPricing(
        catalogTotal,
        pricingAdjustment,
        Number.isFinite(adjustmentValue) ? adjustmentValue : 0
      );
      totalAmount = installmentPricing.finalTotal;
      status = "installment";

      const downPayment = Number(installmentPlan.downPayment ?? 0);
      if (downPayment > totalAmount) {
        return NextResponse.json(
          { error: "Down payment cannot exceed the final sale total" },
          { status: 400 }
        );
      }
    }

    const amountDueNow = hasInstallmentPlan
      ? roundMoney(Number(installmentPlan.downPayment ?? 0))
      : totalAmount;
    const parsedPayments = parseSalePaymentsInput(paymentsInput);
    const salePayments =
      parsedPayments && parsedPayments.length > 0
        ? parsedPayments
        : amountDueNow > 0
          ? [
              {
                method:
                  typeof paymentMethod === "string" && paymentMethod !== "split"
                    ? paymentMethod
                    : "cash",
                amount: amountDueNow,
              },
            ]
          : [];
    const requiresPaymentBalance =
      (status === "completed" || hasInstallmentPlan) && amountDueNow > 0;
    if (
      requiresPaymentBalance &&
      !salePaymentsMatchDue(salePayments, amountDueNow)
    ) {
      return NextResponse.json(
        {
          error: "Payment amounts must add up to the amount due",
        },
        { status: 400 }
      );
    }
    const storedPaymentMethod = summarizeSalePaymentMethod(salePayments);

    // Human-readable ref: REC-YYYYMMDD-0001 (daily sequence); retry on rare collision
    let saleNumber: string;
    let attempts = 0;
    const maxAttempts = 10;

    do {
      saleNumber = await allocateNextSaleNumber(prisma, orgId);

      // Ensure customerId is set when customerName was provided
      // This is a safety check - customerIdToUse should always be set at this point
      if (customerName && !customerIdToUse) {
        console.error(
          "Critical error: customerName provided but customerIdToUse is null"
        );
        return NextResponse.json(
          {
            error:
              "Failed to create or link customer to sale. Please try again.",
          },
          { status: 500 }
        );
      }

      // Try to create the sale with this number
      try {
        const { sale, installmentPlanData } = await prisma.$transaction(
          async (tx) => {
            const sale = await tx.sale.create({
              data: {
                organizationId: orgId,
                branchId,
                saleNumber,
                customerId: customerIdToUse,
                customerName: finalCustomerName,
                customerEmail: customerEmail?.trim() || null,
                customerPhone: customerPhone?.trim() || null,
                totalAmount,
                status,
                paymentMethod: storedPaymentMethod,
                notes,
                userId: ctx.userId,
                items: {
                  create: saleItems,
                },
                payments: {
                  create: salePayments.map((payment, index) => ({
                    method: payment.method,
                    amount: payment.amount,
                    sortOrder: index,
                  })),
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
              },
            });

            let installmentPlanData = null;
            if (hasInstallmentPlan) {
              const downPayment = roundMoney(
                Number(installmentPlan.downPayment ?? 0)
              );
              const numberOfInstallments = Math.max(
                1,
                Math.round(Number(installmentPlan.numberOfInstallments))
              );
              const frequency =
                typeof installmentPlan.frequency === "string" &&
                installmentPlan.frequency.trim()
                  ? installmentPlan.frequency
                  : "monthly";
              const remainingAmount = roundMoney(totalAmount - downPayment);
              const baseInstallment = roundMoney(
                remainingAmount / numberOfInstallments
              );
              const start = installmentPlan.startDate
                ? new Date(installmentPlan.startDate)
                : new Date();

              const plan = await tx.installmentPlan.create({
                data: {
                  saleId: sale.id,
                  totalAmount,
                  catalogTotal: installmentPricing.catalogTotal,
                  pricingAdjustment: installmentPricing.pricingAdjustment,
                  adjustmentValue: installmentPricing.adjustmentValue,
                  adjustmentAmount: installmentPricing.adjustmentAmount,
                  downPayment,
                  remainingAmount,
                  numberOfInstallments,
                  installmentAmount: baseInstallment,
                  frequency,
                  startDate: start,
                  status: "active",
                },
              });

              const schedule = buildInstallmentPaymentSchedule({
                remainingAmount,
                numberOfInstallments,
                frequency,
                startDate: start,
              });

              await tx.installmentPayment.createMany({
                data: schedule.map((entry) => ({
                  installmentPlanId: plan.id,
                  installmentNumber: entry.installmentNumber,
                  dueDate: entry.dueDate,
                  amount: entry.amount,
                  paidAmount: 0,
                  status: "pending",
                })),
              });

              installmentPlanData = await tx.installmentPlan.findUnique({
                where: { id: plan.id },
                include: {
                  payments: {
                    orderBy: { installmentNumber: "asc" },
                  },
                },
              });
            }

            if (saleStatusDeductsStock(status)) {
              for (const item of saleItems) {
                const qty = item.baseQuantity || item.quantity;
                await tx.branchProduct.update({
                  where: {
                    branchId_productId: {
                      branchId,
                      productId: item.productId,
                    },
                  },
                  data: {
                    stock: { decrement: qty },
                  },
                });
              }
            }

            return { sale, installmentPlanData };
          }
        );

        // Log audit
        const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx), {
          branchId: sale.branchId,
        });
        await auditLogger.saleCreated(
          ctx.userId,
          sale.id,
          sale.saleNumber,
          sale.totalAmount,
          metadata
        );

        if (saleStatusDeductsStock(status)) {
          for (const item of saleItems) {
            await syncProductStockFromBranches(item.productId);
          }
        }

        return NextResponse.json(
          redactSaleForClient(
            {
              ...(sale as unknown as Record<string, unknown>),
              installmentPlan: installmentPlanData,
            },
            canViewCost
          ),
          { status: 201 }
        );
      } catch (error: unknown) {
        if (error instanceof TenantAccessError) {
          return NextResponse.json({ error: error.message }, { status: error.status });
        }
        // If it's a unique constraint error and we haven't exceeded max attempts, retry
        const prismaError = error as { code?: string; meta?: { target?: string[] } };
        if (
          prismaError.code === "P2002" &&
          prismaError.meta?.target?.includes("saleNumber") &&
          attempts < maxAttempts
        ) {
          attempts++;
          // Wait a bit before retrying (exponential backoff)
          await new Promise((resolve) => setTimeout(resolve, 100 * attempts));
          continue;
        }
        // If it's not a unique constraint error or we've exceeded attempts, throw
        throw error;
      }
    } while (attempts < maxAttempts);

    // If we've exhausted all attempts, return an error
    return NextResponse.json(
      { error: "Failed to generate unique sale number. Please try again." },
      { status: 500 }
    );
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error creating sale:", error);
    return NextResponse.json(
      { error: "Failed to create sale" },
      { status: 500 }
    );
  }
}

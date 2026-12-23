import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { resolveOperationalBranchId } from "@/lib/branch";
import {
  executeStockTransfer,
  StockTransferError,
} from "@/lib/stock-transfer";
import { parsePageLimit } from "@/lib/api-pagination";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_INVENTORY)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { page, limit, skip } = parsePageLimit(request.nextUrl.searchParams);

    const [transfers, total] = await Promise.all([
      prisma.stockTransfer.findMany({
        where: { organizationId: ctx.organizationId },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          fromBranch: { select: { id: true, name: true } },
          toBranch: { select: { id: true, name: true } },
          product: { select: { id: true, name: true, sku: true } },
          createdBy: { select: { id: true, name: true } },
        },
      }),
      prisma.stockTransfer.count({
        where: { organizationId: ctx.organizationId },
      }),
    ]);

    return NextResponse.json({
      transfers,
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
    console.error("List stock transfers:", error);
    return NextResponse.json(
      { error: "Failed to list transfers" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.EDIT_INVENTORY)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const toBranchId = typeof body.toBranchId === "string" ? body.toBranchId : "";
    const productId = typeof body.productId === "string" ? body.productId : "";
    const quantity = Number(body.quantity);
    const note = typeof body.note === "string" ? body.note : null;

    let fromBranchId =
      typeof body.fromBranchId === "string" ? body.fromBranchId : "";
    if (!fromBranchId) {
      fromBranchId = await resolveOperationalBranchId({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        role: ctx.userRole,
        permissions: ctx.userPermissions,
        request,
      });
    }

    const transfer = await executeStockTransfer({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      role: ctx.userRole,
      permissions: ctx.userPermissions,
      fromBranchId,
      toBranchId,
      productId,
      quantity,
      note,
    });

    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx), {
      branchId: transfer.fromBranch.id,
    });
    await auditLogger.stockTransferred(
      ctx.userId,
      transfer.id,
      {
        productId: transfer.product.id,
        productName: transfer.product.name,
        sku: transfer.product.sku,
        quantity: transfer.quantity,
        fromBranchId: transfer.fromBranch.id,
        fromBranchName: transfer.fromBranch.name,
        toBranchId: transfer.toBranch.id,
        toBranchName: transfer.toBranch.name,
        note: transfer.note,
      },
      metadata
    );

    return NextResponse.json({ transfer }, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof StockTransferError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Stock transfer:", error);
    return NextResponse.json(
      { error: "Failed to transfer stock" },
      { status: 500 }
    );
  }
}
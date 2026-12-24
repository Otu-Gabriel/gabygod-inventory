import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  listAccessibleBranches,
  userCanManageBranches,
  userSeesAllBranches,
} from "@/lib/branch";
import { prisma } from "@/lib/prisma";
import { ensureOrganizationBranches } from "@/lib/branch-bootstrap";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    const orgId = ctx.organizationId;

    await ensureOrganizationBranches(orgId);

    const manageable = userCanManageBranches(ctx.userPermissions);
    const branches =
      manageable && userSeesAllBranches(ctx.userRole, ctx.userPermissions)
        ? await prisma.branch.findMany({
            where: { organizationId: orgId },
            orderBy: [{ isDefault: "desc" }, { name: "asc" }],
          })
        : await listAccessibleBranches(
            orgId,
            ctx.userId,
            ctx.userRole,
            ctx.userPermissions
          );

    const user = await prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { lastActiveBranchId: true },
    });

    return NextResponse.json({
      branches,
      activeBranchId: user?.lastActiveBranchId ?? branches[0]?.id ?? null,
      canManageBranches: manageable,
      canViewConsolidated: userSeesAllBranches(
        ctx.userRole,
        ctx.userPermissions
      ),
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error listing branches:", error);
    return NextResponse.json({ error: "Failed to load branches" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (!userCanManageBranches(ctx.userPermissions)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;
    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const code = body.code ? String(body.code).trim() : null;
    const address = body.address ? String(body.address).trim() : null;
    const productAssignments = Array.isArray(body.productAssignments)
      ? body.productAssignments
      : null; // null = assign all products (default)

    if (!name) {
      return NextResponse.json({ error: "Branch name is required" }, { status: 400 });
    }

    const existing = await prisma.branch.findFirst({
      where: { organizationId: orgId, name: { equals: name, mode: "insensitive" } },
    });
    if (existing) {
      return NextResponse.json(
        { error: "A branch with this name already exists" },
        { status: 400 }
      );
    }

    const branch = await prisma.$transaction(async (tx) => {
      const created = await tx.branch.create({
        data: {
          organizationId: orgId,
          name,
          code,
          address,
          isDefault: false,
          isActive: true,
        },
      });

      const products = await tx.product.findMany({
        where: { organizationId: orgId },
        select: { id: true },
      });

      if (products.length > 0) {
        const assignmentMap = new Map<string, { stock?: number; price?: number | null; isVisible?: boolean }>();
        if (productAssignments) {
          for (const a of productAssignments) {
            assignmentMap.set(a.productId, {
              stock: a.stock,
              price: a.price,
              isVisible: a.isVisible !== false,
            });
          }
        }

        const productsToCreate = productAssignments
          ? products.filter((p) => assignmentMap.has(p.id))
          : products;

        await tx.branchProduct.createMany({
          data: productsToCreate.map((p) => {
            const assignment = assignmentMap.get(p.id);
            return {
              branchId: created.id,
              productId: p.id,
              stock: assignment?.stock ?? 0,
              minStock: 0,
              price: assignment?.price ?? null,
              isVisible: assignment ? assignment.isVisible !== false : true,
            };
          }),
          skipDuplicates: true,
        });
      }

      return created;
    });

    return NextResponse.json(branch, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error creating branch:", error);
    return NextResponse.json({ error: "Failed to create branch" }, { status: 500 });
  }
}
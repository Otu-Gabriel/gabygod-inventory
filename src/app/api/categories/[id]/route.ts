import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { auditLogger, getRequestMetadata } from "@/lib/audit";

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
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_CATEGORIES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const category = await prisma.category.findFirst({ where: { id: id, organizationId: orgId },
      include: {
        _count: {
          select: { brands: true, products: true },
        },
      },
    });

    if (!category) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(category);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching category:", error);
    return NextResponse.json(
      { error: "Failed to fetch category" },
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
      !hasPermission(ctx.session.user.permissions, Permission.EDIT_CATEGORIES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }


    const orgId = ctx.organizationId;
    const body = await request.json();
    const { name, description } = body;

    // Check if name is being changed and if it already exists
    if (name) {
      const existingCategory = await prisma.category.findFirst({ where: { organizationId: orgId, name } });

      if (existingCategory && existingCategory.id !== id) {
        return NextResponse.json(
          { error: "Category name already exists" },
          { status: 400 }
        );
      }
    }

    // Get old category data for audit
    const oldCategory = await prisma.category.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!oldCategory) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }

    const category = await prisma.category.update({ where: { id: id, organizationId: orgId },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
      },
    });

    if (name && name !== oldCategory.name) {
      await prisma.product.updateMany({
        where: { organizationId: orgId, categoryId: id },
        data: { category: category.name },
      });
    }

    // Log audit
    const rawMetadata = getRequestMetadata(request);
    const metadata = {
      ipAddress: rawMetadata.ipAddress ?? undefined,
      userAgent: rawMetadata.userAgent ?? undefined,
    };
    const changes: Record<string, any> = {};
    if (oldCategory) {
      if (name && name !== oldCategory.name)
        changes.name = { from: oldCategory.name, to: name };
      if (description !== undefined && description !== oldCategory.description)
        changes.description = {
          from: oldCategory.description,
          to: description,
        };
    }
    await auditLogger.categoryUpdated(
      ctx.userId,
      category.id,
      category.name,
      changes,
      metadata
    );

    return NextResponse.json(category);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error updating category:", error);
    return NextResponse.json(
      { error: "Failed to update category" },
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
      !hasPermission(ctx.session.user.permissions, Permission.DELETE_CATEGORIES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    // Check if category has brands
    const category = await prisma.category.findFirst({ where: { id: id, organizationId: orgId },
      include: {
        _count: {
          select: { brands: true, products: true },
        },
      },
    });

    if (!category) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404 }
      );
    }

    if (category._count.brands > 0) {
      return NextResponse.json(
        {
          error:
            "Cannot delete category with associated brands. Please delete brands first.",
        },
        { status: 400 }
      );
    }

    if (category._count.products > 0) {
      return NextResponse.json(
        {
          error:
            "Cannot delete category with associated products. Reassign those products first.",
        },
        { status: 400 }
      );
    }

    await prisma.category.delete({ where: { id: id },
    });

    // Log audit
    const rawMetadata = getRequestMetadata(request);
    const metadata = {
      ipAddress: rawMetadata.ipAddress ?? undefined,
      userAgent: rawMetadata.userAgent ?? undefined,
    };
    await auditLogger.categoryDeleted(
      ctx.userId,
      category.id,
      category.name,
      metadata
    );

    return NextResponse.json({ message: "Category deleted successfully" });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error deleting category:", error);
    return NextResponse.json(
      { error: "Failed to delete category" },
      { status: 500 }
    );
  }
}

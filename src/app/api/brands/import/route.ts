import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { auditLogger, getRequestMetadata } from "@/lib/audit";
import {
  validateImportFile,
  validateImportRowCount,
} from "@/lib/file-upload-limits";
import * as XLSX from "xlsx";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.CREATE_BRANDS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const fileValidation = validateImportFile(file);
    if (!fileValidation.ok) {
      return NextResponse.json({ error: fileValidation.error }, { status: 400 });
    }

    // Read file buffer
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(worksheet) as any[];

    if (data.length === 0) {
      return NextResponse.json(
        { error: "Excel file is empty" },
        { status: 400 }
      );
    }

    const rowValidation = validateImportRowCount(data.length);
    if (!rowValidation.ok) {
      return NextResponse.json({ error: rowValidation.error }, { status: 400 });
    }

    // Expected columns: Name, Category (category name), Description (optional)
    const results = {
      success: 0,
      failed: 0,
      errors: [] as string[],
    };

    const rawMetadata = getRequestMetadata(request);
    const metadata = {
      ipAddress: rawMetadata.ipAddress ?? undefined,
      userAgent: rawMetadata.userAgent ?? undefined,
    };

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const name = row.Name || row.name || row["Brand Name"];
      const categoryName = row.Category || row.category || row["Category Name"];
      const description = row.Description || row.description || null;

      if (!name || !categoryName) {
        results.failed++;
        results.errors.push(
          `Row ${i + 2}: Missing brand name or category name`
        );
        continue;
      }

      try {
        // Find category by name
        const category = await prisma.category.findFirst({
          where: { organizationId: orgId, name: String(categoryName).trim() },
        });

        if (!category) {
          results.failed++;
          results.errors.push(
            `Row ${i + 2}: Category "${categoryName}" not found`
          );
          continue;
        }

        // Check if brand already exists in this category
        const existing = await prisma.brand.findFirst({
          where: {
            organizationId: orgId,
            name: String(name).trim(),
            categoryId: category.id,
          },
        });

        if (existing) {
          results.failed++;
          results.errors.push(
            `Row ${i + 2}: Brand "${name}" already exists in category "${categoryName}"`
          );
          continue;
        }

        const brand = await prisma.brand.create({
          data: {
            organizationId: orgId,
            name: String(name).trim(),
            description: description ? String(description).trim() : null,
            categoryId: category.id,
          },
        });

        await auditLogger.brandCreated(
          ctx.userId,
          brand.id,
          brand.name,
          metadata
        );

        results.success++;
      } catch (error) {
        if (error instanceof TenantAccessError) {
          return NextResponse.json({ error: error.message }, { status: error.status });
        }
        results.failed++;
        results.errors.push(
          `Row ${i + 2}: ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }
    }

    return NextResponse.json({
      message: `Import completed: ${results.success} succeeded, ${results.failed} failed`,
      results,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error importing brands:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to import brands" },
      { status: 500 }
    );
  }
}

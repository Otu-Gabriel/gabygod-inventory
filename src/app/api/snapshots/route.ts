import { NextRequest, NextResponse } from "next/server";
import { Permission, ReportSnapshotType } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  createInventorySnapshot,
  userCanCreateSnapshot,
  userCanViewSnapshots,
  type InventorySnapshotSummary,
} from "@/lib/inventory-snapshot";
import {
  redactInventorySnapshotSummary,
  viewerMaySeeSnapshotCost,
} from "@/lib/snapshot-cost-access";
import { createCombinedSnapshot } from "@/lib/report-snapshot";
import {
  defaultCombinedSnapshotName,
  resolveSnapshotPeriod,
} from "@/lib/snapshot-period";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireTenantSession();
    const permissions = ctx.session.user.permissions ?? [];

    if (!userCanViewSnapshots(permissions)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const snapshots = await prisma.inventorySnapshot.findMany({
      where: { organizationId: ctx.organizationId },
      orderBy: { capturedAt: "desc" },
      select: {
        id: true,
        name: true,
        note: true,
        snapshotType: true,
        capturedAt: true,
        createdAt: true,
        includeCost: true,
        periodLabel: true,
        summary: true,
        salesSummary: true,
        createdBy: {
          select: { id: true, name: true },
        },
        _count: { select: { lines: true } },
      },
    });

    const canViewCost = hasPermission(
      permissions,
      Permission.VIEW_PRODUCT_COST
    );

    return NextResponse.json({
      snapshots: snapshots.map((snapshot) => {
        const includeCost = viewerMaySeeSnapshotCost(
          snapshot.includeCost,
          canViewCost
        );
        return {
          ...snapshot,
          includeCost,
          summary: redactInventorySnapshotSummary(
            snapshot.summary as unknown as InventorySnapshotSummary,
            includeCost
          ),
        };
      }),
      canCreate: userCanCreateSnapshot(permissions),
      canDelete:
        permissions.includes(Permission.FULL_ACCESS) ||
        permissions.includes(Permission.DELETE_INVENTORY_SNAPSHOT),
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("List snapshots error:", error);
    return NextResponse.json(
      { error: "Failed to list snapshots" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    const permissions = ctx.session.user.permissions ?? [];

    if (!userCanCreateSnapshot(permissions)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const note = typeof body.note === "string" ? body.note.trim() : "";
    const snapshotType =
      body.type === "combined"
        ? ReportSnapshotType.COMBINED
        : ReportSnapshotType.INVENTORY;
    const startDate =
      typeof body.startDate === "string" ? body.startDate : undefined;
    const endDate =
      typeof body.endDate === "string" ? body.endDate : undefined;

    const includeCost = hasPermission(
      permissions,
      Permission.VIEW_PRODUCT_COST
    );

    if (snapshotType === ReportSnapshotType.COMBINED) {
      const period = resolveSnapshotPeriod({ startDate, endDate });
      const resolvedName =
        name ||
        defaultCombinedSnapshotName(period);

      const snapshot = await createCombinedSnapshot({
        organizationId: ctx.organizationId,
        createdById: ctx.userId,
        name: resolvedName,
        note: note || null,
        includeCost,
        periodInput: { startDate, endDate },
      });

      return NextResponse.json({ snapshot }, { status: 201 });
    }

    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const snapshot = await createInventorySnapshot({
      organizationId: ctx.organizationId,
      createdById: ctx.userId,
      name,
      note: note || null,
      includeCost,
    });

    return NextResponse.json({ snapshot }, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Create snapshot error:", error);
    return NextResponse.json(
      { error: "Failed to create snapshot" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { buildTenantNotifications } from "@/lib/notifications/tenant-notifications";
import {
  applyDismissals,
  type AppNotification,
  type NotificationsResponse,
} from "@/lib/notifications/types";
import {
  dismissNotifications,
  getDismissedNotificationKeys,
} from "@/lib/notifications/dismissals";
import {
  getCachedNotificationPayload,
  setCachedNotificationPayload,
} from "@/lib/notifications/cache";
import { resolveOperationalBranchId } from "@/lib/branch";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    let branchId: string | null = null;
    try {
      branchId = await resolveOperationalBranchId({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        role: ctx.userRole,
        permissions: ctx.userPermissions,
        request,
      });
    } catch {
      branchId = null;
    }
    const cacheKey = `tenant:${ctx.organizationId}:${ctx.userId}:${branchId ?? "none"}:${ctx.session.user.role}:${String(ctx.session.user.emailVerified)}`;
    let all = getCachedNotificationPayload<AppNotification[]>(cacheKey);
    if (!all) {
      all = await buildTenantNotifications({
        user: {
          role: ctx.session.user.role,
          permissions: ctx.session.user.permissions,
          emailVerified: ctx.session.user.emailVerified,
        },
        organizationId: ctx.organizationId,
        branchId,
      });
      setCachedNotificationPayload(cacheKey, all);
    }
    const dismissed = await getDismissedNotificationKeys(ctx.userId);
    const notifications = applyDismissals(all, dismissed);

    const response: NotificationsResponse = {
      notifications,
      unreadCount: notifications.length,
    };

    return NextResponse.json(response, {
      headers: { "Cache-Control": "private, max-age=15" },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Tenant notifications:", error);
    return NextResponse.json(
      { error: "Failed to load notifications" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    const body = await request.json();
    const keys = Array.isArray(body.keys) ? body.keys : [];

    if (keys.length === 0) {
      return NextResponse.json({ error: "No notification keys provided" }, { status: 400 });
    }

    let branchId: string | null = null;
    try {
      branchId = await resolveOperationalBranchId({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        role: ctx.userRole,
        permissions: ctx.userPermissions,
        request,
      });
    } catch {
      branchId = null;
    }
    const all = await buildTenantNotifications({
      user: {
        role: ctx.session.user.role,
        permissions: ctx.session.user.permissions,
        emailVerified: ctx.session.user.emailVerified,
      },
      organizationId: ctx.organizationId,
      branchId,
    });
    const dismissible = new Set(
      all.filter((n) => n.dismissible).map((n) => n.id)
    );
    const toDismiss = keys.filter((k: string) => dismissible.has(k));

    await dismissNotifications(ctx.userId, toDismiss);
    return NextResponse.json({ success: true, dismissed: toDismiss.length });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Failed to dismiss notifications" },
      { status: 500 }
    );
  }
}

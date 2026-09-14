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

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await requireTenantSession();
    const cacheKey = `tenant:${ctx.organizationId}:${ctx.userId}:${ctx.session.user.role}:${String(ctx.session.user.emailVerified)}`;
    let all = getCachedNotificationPayload<AppNotification[]>(cacheKey);
    if (!all) {
      all = await buildTenantNotifications({
        user: {
          role: ctx.session.user.role,
          permissions: ctx.session.user.permissions,
          emailVerified: ctx.session.user.emailVerified,
        },
        organizationId: ctx.organizationId,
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
    const ctx = await requireTenantSession();
    const body = await request.json();
    const keys = Array.isArray(body.keys) ? body.keys : [];

    if (keys.length === 0) {
      return NextResponse.json({ error: "No notification keys provided" }, { status: 400 });
    }

    const all = await buildTenantNotifications({
      user: {
        role: ctx.session.user.role,
        permissions: ctx.session.user.permissions,
        emailVerified: ctx.session.user.emailVerified,
      },
      organizationId: ctx.organizationId,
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

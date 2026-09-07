import { NextRequest, NextResponse } from "next/server";
import { getOrganizationSettings } from "@/lib/settings";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { isSafeExternalAssetUrl } from "@/lib/safe-external-url";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    const organizationId = ctx.organizationId;

    const settings = await getOrganizationSettings(organizationId);
    const faviconUrl = settings.faviconUrl;

    if (!faviconUrl) {
      return new NextResponse(null, { status: 404 });
    }

    if (!isSafeExternalAssetUrl(faviconUrl)) {
      return new NextResponse(null, { status: 404 });
    }

    const faviconResponse = await fetch(faviconUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
    });

    if (!faviconResponse.ok) {
      return new NextResponse(null, { status: 404 });
    }

    const faviconBuffer = await faviconResponse.arrayBuffer();
    const contentType =
      faviconResponse.headers.get("content-type") || "image/x-icon";

    return new NextResponse(faviconBuffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return new NextResponse(null, { status: error.status === 401 ? 401 : 404 });
    }
    return new NextResponse(null, { status: 404 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant";
import { getOrganizationSettings } from "@/lib/settings";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const queryOrgId = request.nextUrl.searchParams.get("organizationId");
    const ctx = await getSessionContext();
    const organizationId =
      queryOrgId || ctx?.organizationId || null;

    let faviconUrl: string | null = null;

    if (organizationId) {
      const settings = await getOrganizationSettings(organizationId);
      faviconUrl = settings.faviconUrl;
    } else {
      const settings = await prisma.organizationSettings.findFirst({
        where: { faviconUrl: { not: null } },
        orderBy: { updatedAt: "asc" },
        select: { faviconUrl: true },
      });
      faviconUrl = settings?.faviconUrl ?? null;
    }

    if (!faviconUrl) {
      return new NextResponse(null, { status: 404 });
    }

    const faviconResponse = await fetch(faviconUrl);

    if (!faviconResponse.ok) {
      return new NextResponse(null, { status: 404 });
    }

    const faviconBuffer = await faviconResponse.arrayBuffer();
    const contentType = faviconResponse.headers.get("content-type") || "image/x-icon";

    return new NextResponse(faviconBuffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    return new NextResponse(null, { status: 404 });
  }
}

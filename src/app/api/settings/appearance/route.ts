import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_THEME_PREFERENCE,
  DEFAULT_UI_FONT_SCALE,
  normalizeThemePreference,
  normalizeUiFontScale,
  THEME_PREFERENCES,
  UI_FONT_SCALE_MAX,
  UI_FONT_SCALE_MIN,
  type UserAppearancePreferences,
} from "@/lib/user-preferences";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function toAppearanceResponse(user: {
  uiFontScale: number;
  themePreference: string;
}): UserAppearancePreferences {
  return {
    uiFontScale: normalizeUiFontScale(user.uiFontScale),
    themePreference: normalizeThemePreference(user.themePreference),
  };
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { uiFontScale: true, themePreference: true },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(toAppearanceResponse(user), {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    console.error("Error fetching appearance preferences:", error);
    return NextResponse.json(
      { error: "Failed to fetch appearance preferences" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { uiFontScale, themePreference } = body;

    if (uiFontScale !== undefined) {
      const n = Number(uiFontScale);
      if (!Number.isInteger(n) || n < UI_FONT_SCALE_MIN || n > UI_FONT_SCALE_MAX) {
        return NextResponse.json(
          {
            error: `UI font scale must be an integer between ${UI_FONT_SCALE_MIN} and ${UI_FONT_SCALE_MAX}`,
          },
          { status: 400 }
        );
      }
    }

    if (
      themePreference !== undefined &&
      !THEME_PREFERENCES.includes(themePreference)
    ) {
      return NextResponse.json({ error: "Invalid theme preference" }, { status: 400 });
    }

    const user = await prisma.user.update({
      where: { id: session.user.id },
      data: {
        ...(uiFontScale !== undefined && { uiFontScale: Number(uiFontScale) }),
        ...(themePreference !== undefined && { themePreference }),
      },
      select: { uiFontScale: true, themePreference: true },
    });

    return NextResponse.json(toAppearanceResponse(user), {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    console.error("Error updating appearance preferences:", error);
    return NextResponse.json(
      { error: "Failed to update appearance preferences" },
      { status: 500 }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

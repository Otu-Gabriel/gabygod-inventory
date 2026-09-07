import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/tenant";
import {
  AccountDeletionError,
  assertDeleteConfirmation,
  deletePlatformAdminAccount,
  getPlatformAccountDeletionEligibility,
  verifyUserPassword,
} from "@/lib/account-deletion";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await requirePlatformAdmin();
    const eligibility = await getPlatformAccountDeletionEligibility();
    return NextResponse.json({
      ...eligibility,
      email: ctx.session.user.email,
    });
  } catch (error) {
    const status =
      error instanceof Error && "status" in error
        ? (error as { status: number }).status
        : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const ctx = await requirePlatformAdmin();
    const body = await request.json();
    const { password, confirmation } = body ?? {};

    assertDeleteConfirmation(confirmation);
    await verifyUserPassword(ctx.userId, password);
    await deletePlatformAdminAccount(ctx.userId);

    return NextResponse.json({
      success: true,
      message: "Your platform admin account has been deleted. You will be signed out.",
    });
  } catch (error) {
    if (error instanceof AccountDeletionError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    const status =
      error instanceof Error && "status" in error
        ? (error as { status: number }).status
        : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}

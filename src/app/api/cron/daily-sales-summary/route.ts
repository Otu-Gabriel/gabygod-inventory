import { NextRequest, NextResponse } from "next/server";
import { runDailySalesSummaryJob } from "@/lib/email/daily-sales-summary";
import { runAutoSnapshotJob } from "@/lib/auto-snapshot";
import { runSubscriptionLifecycleJob } from "@/lib/subscription-lifecycle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Hobby-friendly: one daily cron (vercel.json). Runs tenant email summary + auto snapshots.
 * Schedule UTC after your latest local send/snapshot times (catch-up handles earlier times).
 *
 * Auth: Authorization: Bearer <CRON_SECRET>
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not set on the server" },
      { status: 503 }
    );
  }

  const auth = request.headers.get("authorization");
  const bearer = auth?.startsWith("Bearer ") ? auth.slice(7) : null;
  const querySecret = request.nextUrl.searchParams.get("secret");
  const token = bearer || querySecret;
  if (token !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [summaryResult, snapshotResult, lifecycleResult] = await Promise.all([
    runDailySalesSummaryJob(),
    runAutoSnapshotJob(),
    runSubscriptionLifecycleJob(),
  ]);

  const summaryPayload =
    "results" in summaryResult
      ? {
          sentCount: summaryResult.results.filter((r) => r.sent).length,
          total: summaryResult.results.length,
          results: summaryResult.results,
        }
      : summaryResult;

  const snapshotPayload =
    "results" in snapshotResult
      ? {
          createdCount: snapshotResult.results.filter((r) => r.created).length,
          total: snapshotResult.results.length,
          results: snapshotResult.results,
        }
      : snapshotResult;

  const hasError =
    ("error" in summaryResult && summaryResult.error) ||
    ("error" in snapshotResult && snapshotResult.error);

  return NextResponse.json(
    {
      ok: !hasError,
      dailySalesSummary: summaryPayload,
      autoSnapshots: snapshotPayload,
      subscriptionLifecycle: lifecycleResult,
    },
    { status: hasError ? 500 : 200 }
  );
}

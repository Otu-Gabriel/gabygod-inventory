import {
  AutoSnapshotFrequency,
  ReportSnapshotType,
  Role,
} from "@prisma/client";
import { DateTime } from "luxon";
import { prisma } from "@/lib/prisma";
import { createInventorySnapshot } from "@/lib/inventory-snapshot";
import { createCombinedSnapshot } from "@/lib/report-snapshot";
import {
  autoSnapshotFrequencyLabel,
  buildAutoSnapshotPeriod,
  findPendingAutoSnapshot,
} from "@/lib/auto-snapshot-schedule";
import { resolveSnapshotPeriod } from "@/lib/snapshot-period";

export type AutoSnapshotResult =
  | { created: true; snapshotId: string; snapshotKey: string }
  | { created: false; reason: string }
  | { created: false; error: string };

export type AutoSnapshotOrgResult = AutoSnapshotResult & {
  organizationId?: string;
};

async function resolveSnapshotActorId(organizationId: string): Promise<string | null> {
  const admin = await prisma.user.findFirst({
    where: { organizationId, role: Role.ADMIN },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (admin) return admin.id;

  const anyUser = await prisma.user.findFirst({
    where: { organizationId },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return anyUser?.id ?? null;
}

function buildAutoSnapshotName(input: {
  snapshotType: ReportSnapshotType;
  frequency: AutoSnapshotFrequency;
  anchorYmd: string;
  timeZone: string;
  periodLabel: string;
}): string {
  const kind =
    input.snapshotType === ReportSnapshotType.COMBINED ? "Business" : "Inventory";
  const stamp = DateTime.fromISO(input.anchorYmd, { zone: input.timeZone }).toFormat(
    "d MMM yyyy"
  );
  return `Auto · ${kind} · ${stamp} · ${autoSnapshotFrequencyLabel(input.frequency)} · ${input.periodLabel}`;
}

export async function runAutoSnapshotForOrg(
  organizationId: string,
  options: { forceTest?: boolean } = {}
): Promise<AutoSnapshotResult> {
  const row = await prisma.organizationSettings.findUnique({
    where: { organizationId },
  });

  if (!row) {
    return { created: false, reason: "no_settings" };
  }
  if (!options.forceTest && !row.autoSnapshotEnabled) {
    return { created: false, reason: "disabled" };
  }

  const actorId = await resolveSnapshotActorId(organizationId);
  if (!actorId) {
    return { created: false, reason: "no_user_for_org" };
  }

  const timeZone = row.autoSnapshotTimezone || "UTC";
  const scheduleHm = row.autoSnapshotTime || "23:59";
  const frequency = row.autoSnapshotFrequency;
  const dayOfMonth = row.autoSnapshotDayOfMonth ?? 1;
  const dayOfWeek = row.autoSnapshotDayOfWeek ?? 7;

  let anchorYmd: string;
  let snapshotKey: string;

  if (options.forceTest) {
    anchorYmd = DateTime.now().setZone(timeZone).toISODate()!;
    snapshotKey = `test:${buildAutoSnapshotPeriod(frequency, anchorYmd, timeZone).endDate}:${Date.now()}`;
  } else {
    const pending = findPendingAutoSnapshot({
      frequency,
      timeZone,
      scheduleHm,
      dayOfMonth,
      dayOfWeek,
      lastKey: row.lastAutoSnapshotKey,
    });
    if ("reason" in pending) {
      return { created: false, reason: pending.reason };
    }
    anchorYmd = pending.anchorYmd;
    snapshotKey = pending.snapshotKey;
  }

  const periodDates = buildAutoSnapshotPeriod(frequency, anchorYmd, timeZone);
  const period = resolveSnapshotPeriod(
    { startDate: periodDates.startDate, endDate: periodDates.endDate },
    new Date()
  );
  const name = buildAutoSnapshotName({
    snapshotType: row.autoSnapshotType,
    frequency,
    anchorYmd,
    timeZone,
    periodLabel: period.label,
  });

  try {
    const includeCost = row.autoSnapshotIncludeCost;
    const note = options.forceTest
      ? "Manual test from system preferences"
      : "Created automatically by scheduled snapshot job";

    const snapshot =
      row.autoSnapshotType === ReportSnapshotType.COMBINED
        ? await createCombinedSnapshot({
            organizationId,
            createdById: actorId,
            name,
            note,
            includeCost,
            periodInput: periodDates,
          })
        : await createInventorySnapshot({
            organizationId,
            createdById: actorId,
            name,
            note,
            includeCost,
          });

    if (!options.forceTest) {
      await prisma.organizationSettings.update({
        where: { organizationId },
        data: { lastAutoSnapshotKey: snapshotKey },
      });
    }

    return { created: true, snapshotId: snapshot.id, snapshotKey };
  } catch (error) {
    const message = error instanceof Error ? error.message : "create_failed";
    return { created: false, error: message };
  }
}

export async function runAutoSnapshotJob(
  options: { forceTest?: boolean; organizationId?: string } = {}
): Promise<AutoSnapshotResult | { results: AutoSnapshotOrgResult[] }> {
  if (options.organizationId) {
    return runAutoSnapshotForOrg(options.organizationId, options);
  }

  const orgSettings = await prisma.organizationSettings.findMany({
    where: options.forceTest
      ? {}
      : { autoSnapshotEnabled: true },
    select: { organizationId: true },
  });

  const results: AutoSnapshotOrgResult[] = [];
  for (const { organizationId } of orgSettings) {
    const result = await runAutoSnapshotForOrg(organizationId, options);
    results.push({ ...result, organizationId });
  }

  if (results.length === 0) {
    return { created: false, reason: "no_organizations" };
  }

  const createdCount = results.filter((r) => r.created).length;
  const errors = results
    .filter((r): r is AutoSnapshotOrgResult & { created: false; error: string } =>
      "error" in r
    )
    .map((r) => r.error);

  if (errors.length > 0 && createdCount === 0) {
    return { created: false, error: errors.join("; ") };
  }

  return { results };
}

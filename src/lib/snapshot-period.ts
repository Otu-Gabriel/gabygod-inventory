export interface SnapshotPeriodInput {
  startDate?: string | null;
  endDate?: string | null;
}

export interface ResolvedSnapshotPeriod {
  start: Date | null;
  end: Date;
  label: string;
}

function parseDateOnly(value: string, endOfDay: boolean): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const parsed = new Date(trimmed);
  if (isNaN(parsed.getTime())) return null;

  if (endOfDay) {
    parsed.setHours(23, 59, 59, 999);
  } else {
    parsed.setHours(0, 0, 0, 0);
  }

  return parsed;
}

function formatPeriodDate(date: Date) {
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatCaptureTimestamp(date: Date) {
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function resolveSnapshotPeriod(
  input: SnapshotPeriodInput,
  capturedAt: Date = new Date()
): ResolvedSnapshotPeriod {
  const start = input.startDate
    ? parseDateOnly(input.startDate, false)
    : null;
  const explicitEnd = input.endDate
    ? parseDateOnly(input.endDate, true)
    : null;
  const end = explicitEnd ?? capturedAt;

  let label: string;
  if (start && explicitEnd) {
    label = `${formatPeriodDate(start)} – ${formatPeriodDate(explicitEnd)}`;
  } else if (start) {
    label = `${formatPeriodDate(start)} – ${formatPeriodDate(end)}`;
  } else if (explicitEnd) {
    label = `Through ${formatPeriodDate(explicitEnd)}`;
  } else {
    label = `All time (through ${formatCaptureTimestamp(capturedAt)})`;
  }

  return { start, end, label };
}

export function defaultCombinedSnapshotName(
  period: ResolvedSnapshotPeriod,
  capturedAt: Date = new Date()
) {
  const stamp = formatCaptureTimestamp(capturedAt);
  return `Business snapshot · ${stamp} · ${period.label}`;
}

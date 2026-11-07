import { DateTime } from "luxon";
import { AutoSnapshotFrequency } from "@prisma/client";
import { isMidnightEndWindowTime } from "@/lib/daily-summary-time";

const MAX_CATCH_UP_DAYS = 93;

export function parseScheduleHm(value: string): { h: number; m: number } {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value?.trim() || "");
  if (!match) return { h: 23, m: 59 };
  return { h: parseInt(match[1], 10), m: parseInt(match[2], 10) };
}

function validZone(timeZone: string): string {
  return DateTime.now().setZone(timeZone).isValid ? timeZone : "UTC";
}

function closeTime(day: DateTime, scheduleHm: string): DateTime {
  const { h, m } = parseScheduleHm(scheduleHm);
  return day.startOf("day").set({ hour: h, minute: m, second: 0, millisecond: 0 });
}

function isMonthlyEndDay(day: DateTime): boolean {
  return day.day === day.endOf("month").day;
}

function monthlyDayTarget(dayOfMonth: number, day: DateTime): number {
  const clamped = Math.min(Math.max(dayOfMonth, 1), 28);
  return Math.min(clamped, day.endOf("month").day);
}

function isFrequencyAnchorDay(
  frequency: AutoSnapshotFrequency,
  day: DateTime,
  dayOfMonth: number,
  dayOfWeek: number
): boolean {
  switch (frequency) {
    case AutoSnapshotFrequency.DAILY:
      return true;
    case AutoSnapshotFrequency.WEEKLY:
      return day.weekday === dayOfWeek;
    case AutoSnapshotFrequency.MONTHLY_END:
      return isMonthlyEndDay(day);
    case AutoSnapshotFrequency.MONTHLY_DAY:
      return day.day === monthlyDayTarget(dayOfMonth, day);
    default:
      return false;
  }
}

export function buildAutoSnapshotKey(
  frequency: AutoSnapshotFrequency,
  day: DateTime
): string {
  switch (frequency) {
    case AutoSnapshotFrequency.DAILY:
      return `daily:${day.toISODate()}`;
    case AutoSnapshotFrequency.WEEKLY:
      return `weekly:${day.toFormat("kkkk-'W'WW")}`;
    case AutoSnapshotFrequency.MONTHLY_END:
    case AutoSnapshotFrequency.MONTHLY_DAY:
      return `monthly:${day.toFormat("yyyy-MM")}`;
    default:
      return `snapshot:${day.toISODate()}`;
  }
}

export function buildAutoSnapshotPeriod(
  frequency: AutoSnapshotFrequency,
  anchorYmd: string,
  timeZone: string
): { startDate: string; endDate: string } {
  const zone = validZone(timeZone);
  const day = DateTime.fromISO(anchorYmd, { zone }).startOf("day");

  switch (frequency) {
    case AutoSnapshotFrequency.DAILY:
      return { startDate: anchorYmd, endDate: anchorYmd };
    case AutoSnapshotFrequency.WEEKLY: {
      // Period ends on the scheduled weekday (anchor), not the full Mon–Sun calendar week.
      const weekStart = day.startOf("week");
      return {
        startDate: weekStart.toISODate()!,
        endDate: anchorYmd,
      };
    }
    case AutoSnapshotFrequency.MONTHLY_END:
    case AutoSnapshotFrequency.MONTHLY_DAY: {
      const monthStart = day.startOf("month");
      return {
        startDate: monthStart.toISODate()!,
        endDate: anchorYmd,
      };
    }
    default:
      return { startDate: anchorYmd, endDate: anchorYmd };
  }
}

export function autoSnapshotFrequencyLabel(
  frequency: AutoSnapshotFrequency
): string {
  switch (frequency) {
    case AutoSnapshotFrequency.DAILY:
      return "Daily";
    case AutoSnapshotFrequency.WEEKLY:
      return "Weekly";
    case AutoSnapshotFrequency.MONTHLY_END:
      return "Month end";
    case AutoSnapshotFrequency.MONTHLY_DAY:
      return "Monthly (fixed day)";
    default:
      return frequency;
  }
}

export function findPendingAutoSnapshot(input: {
  frequency: AutoSnapshotFrequency;
  timeZone: string;
  scheduleHm: string;
  dayOfMonth: number;
  dayOfWeek: number;
  lastKey: string | null;
}):
  | { anchorYmd: string; snapshotKey: string }
  | { reason: string } {
  if (isMidnightEndWindowTime(input.scheduleHm)) {
    return { reason: "invalid_schedule_time" };
  }

  const zone = validZone(input.timeZone);
  const nowZ = DateTime.now().setZone(zone);
  const today = nowZ.startOf("day");

  /**
   * Always take only the latest due period.
   * Missed older periods are skipped so catch-up never stamps past weeks/days.
   * Keys are lexicographically ordered for daily:/weekly:/monthly: formats.
   */
  let latestDue: { anchorYmd: string; snapshotKey: string } | null = null;

  let day = today.minus({ days: MAX_CATCH_UP_DAYS });
  while (day <= today) {
    if (
      isFrequencyAnchorDay(
        input.frequency,
        day,
        input.dayOfMonth,
        input.dayOfWeek
      )
    ) {
      const anchorYmd = day.toISODate()!;
      const snapshotKey = buildAutoSnapshotKey(input.frequency, day);
      const close = closeTime(day, input.scheduleHm);
      if (nowZ >= close) {
        latestDue = { anchorYmd, snapshotKey };
      }
    }
    day = day.plus({ days: 1 });
  }

  if (!latestDue) {
    return { reason: "nothing_pending" };
  }

  if (input.lastKey && latestDue.snapshotKey <= input.lastKey) {
    return { reason: "nothing_pending" };
  }

  return latestDue;
}

import type { TaskFrequency } from './tasks.entities';

export const DEFAULT_TASK_TIMEZONE = 'Asia/Karachi';
const KARACHI_OFFSET_MS = 5 * 60 * 60 * 1000; // UTC+05:00 (no DST)

export type TaskOccurrenceStatus = 'pending' | 'completed' | 'overdue';

export interface ComputedCycle {
  cycleKey: string;
  cycleLabel: string;
  scheduledDate: string; // YYYY-MM-DD in Asia/Karachi
  scheduledAt: Date;
  dueAt: Date;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Returns the YYYY-MM-DD calendar date in Asia/Karachi (UTC+05:00).
 */
export function getKarachiDateString(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + KARACHI_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = pad2(shifted.getUTCMonth() + 1);
  const d = pad2(shifted.getUTCDate());
  return `${y}-${m}-${d}`;
}

/**
 * Given a YYYY-MM-DD calendar date, returns the Monday YYYY-MM-DD of its ISO week (Mon..Sun).
 */
export function getMondayDateString(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const day = utc.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  utc.setUTCDate(utc.getUTCDate() + diffToMonday);
  return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
}

/**
 * Adds N calendar days to a YYYY-MM-DD date string.
 */
export function addCalendarDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
}

/**
 * Converts a YYYY-MM-DD date and HH:MM time in Asia/Karachi (+05:00) to a UTC Date.
 */
export function karachiDateTimeToUtc(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const utcMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0) - KARACHI_OFFSET_MS;
  return new Date(utcMs);
}

/**
 * Computes the current occurrence cycle for a task at `now` in Asia/Karachi.
 * - daily: new cycle every day (YYYY-MM-DD); resets automatically next day.
 * - weekly: new cycle every Monday (week:YYYY-MM-DD); resets automatically next Monday.
 * - one_time: single permanent cycle ('once'); never resets automatically.
 */
export function computeCurrentCycle(
  task: {
    frequency: TaskFrequency;
    startDate: string;
    scheduledTime: string;
    dueDate: string | null;
  },
  now: Date = new Date(),
): ComputedCycle {
  const todayKarachi = getKarachiDateString(now);

  if (task.frequency === 'daily') {
    const effectiveDate =
      todayKarachi < task.startDate ? task.startDate : todayKarachi;
    const scheduledAt = karachiDateTimeToUtc(effectiveDate, task.scheduledTime);
    return {
      cycleKey: effectiveDate,
      cycleLabel: effectiveDate,
      scheduledDate: effectiveDate,
      scheduledAt,
      dueAt: scheduledAt,
    };
  }

  if (task.frequency === 'weekly') {
    const effectiveAnchor =
      todayKarachi < task.startDate ? task.startDate : todayKarachi;
    const monday = getMondayDateString(effectiveAnchor);
    const sunday = addCalendarDays(monday, 6);
    const scheduledDate =
      task.startDate > monday && task.startDate <= sunday
        ? task.startDate
        : monday;
    const scheduledAt = karachiDateTimeToUtc(scheduledDate, task.scheduledTime);
    const dueAt = karachiDateTimeToUtc(sunday, '23:59');
    return {
      cycleKey: `week:${monday}`,
      cycleLabel: `Week of ${monday}`,
      scheduledDate,
      scheduledAt,
      dueAt,
    };
  }

  // one_time
  const scheduledDate = task.startDate;
  const scheduledAt = karachiDateTimeToUtc(scheduledDate, task.scheduledTime);
  const dueDate = task.dueDate && task.dueDate >= task.startDate ? task.dueDate : scheduledDate;
  const dueAt = karachiDateTimeToUtc(dueDate, task.scheduledTime);
  return {
    cycleKey: 'once',
    cycleLabel: 'One-Time',
    scheduledDate,
    scheduledAt,
    dueAt,
  };
}

export function computeOccurrenceStatus(
  occurrence: { isCompleted: boolean; dueAt: Date },
  now: Date = new Date(),
): TaskOccurrenceStatus {
  if (occurrence.isCompleted) {
    return 'completed';
  }
  if (now.getTime() > occurrence.dueAt.getTime()) {
    return 'overdue';
  }
  return 'pending';
}

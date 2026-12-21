import {
  computeCurrentCycle,
  computeOccurrenceStatus,
  getKarachiDateString,
  getMondayDateString,
  karachiDateTimeToUtc,
} from './task-schedule';

describe('task-schedule (Asia/Karachi recurring engine)', () => {
  it('formats Asia/Karachi local date correctly across UTC midnight', () => {
    // 2026-12-21T20:30:00Z is 2026-12-22 01:30 PKT
    const lateUtc = new Date('2026-12-21T20:30:00.000Z');
    expect(getKarachiDateString(lateUtc)).toBe('2026-12-22');
  });

  it('computes Monday start of weekly cycle for every day of the week', () => {
    expect(getMondayDateString('2026-12-21')).toBe('2026-12-21'); // Monday
    expect(getMondayDateString('2026-12-24')).toBe('2026-12-21'); // Thursday
    expect(getMondayDateString('2026-12-27')).toBe('2026-12-21'); // Sunday
    expect(getMondayDateString('2026-12-28')).toBe('2026-12-28'); // Next Monday
  });

  it('generates distinct daily cycle keys on consecutive Asia/Karachi days', () => {
    const task = {
      frequency: 'daily' as const,
      startDate: '2026-12-20',
      scheduledTime: '08:00',
      dueDate: null,
    };
    const day1 = computeCurrentCycle(task, new Date('2026-12-21T04:00:00.000Z')); // 09:00 PKT Dec 21
    const day2 = computeCurrentCycle(task, new Date('2026-12-22T04:00:00.000Z')); // 09:00 PKT Dec 22

    expect(day1.cycleKey).toBe('2026-12-21');
    expect(day2.cycleKey).toBe('2026-12-22');
    expect(day1.cycleKey).not.toBe(day2.cycleKey);
    expect(day1.scheduledAt.toISOString()).toBe('2026-12-21T03:00:00.000Z');
  });

  it('generates distinct weekly cycle keys when crossing into next Monday', () => {
    const task = {
      frequency: 'weekly' as const,
      startDate: '2026-12-21',
      scheduledTime: '09:00',
      dueDate: null,
    };
    const sundayNight = computeCurrentCycle(
      task,
      new Date('2026-12-27T18:00:00.000Z'), // 23:00 PKT Sun Dec 27
    );
    const mondayMorning = computeCurrentCycle(
      task,
      new Date('2026-12-27T20:00:00.000Z'), // 01:00 PKT Mon Dec 28
    );

    expect(sundayNight.cycleKey).toBe('week:2026-12-21');
    expect(mondayMorning.cycleKey).toBe('week:2026-12-28');
  });

  it('keeps one-time cycle key constant across days so it never auto-resets', () => {
    const task = {
      frequency: 'one_time' as const,
      startDate: '2026-12-21',
      scheduledTime: '14:00',
      dueDate: '2026-12-23',
    };
    const day1 = computeCurrentCycle(task, new Date('2026-12-21T05:00:00.000Z'));
    const day5 = computeCurrentCycle(task, new Date('2026-12-26T05:00:00.000Z'));

    expect(day1.cycleKey).toBe('once');
    expect(day5.cycleKey).toBe('once');
    expect(day1.dueAt.toISOString()).toBe(
      karachiDateTimeToUtc('2026-12-23', '14:00').toISOString(),
    );
  });

  it('classifies pending, completed, and overdue statuses accurately', () => {
    const dueAt = new Date('2026-12-21T03:00:00.000Z'); // 08:00 PKT
    expect(
      computeOccurrenceStatus(
        { isCompleted: false, dueAt },
        new Date('2026-12-21T02:30:00.000Z'),
      ),
    ).toBe('pending');
    expect(
      computeOccurrenceStatus(
        { isCompleted: false, dueAt },
        new Date('2026-12-21T03:05:00.000Z'),
      ),
    ).toBe('overdue');
    expect(
      computeOccurrenceStatus(
        { isCompleted: true, dueAt },
        new Date('2026-12-21T05:00:00.000Z'),
      ),
    ).toBe('completed');
  });
});

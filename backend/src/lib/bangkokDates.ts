export const BANGKOK_TIME_ZONE = 'Asia/Bangkok';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const bangkokClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: BANGKOK_TIME_ZONE, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function parseCalendarDate(value: string | null): Date | null | undefined {
  if (value === null) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return null;

  const utcMidnight = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(utcMidnight.getTime()) || utcMidnight.toISOString().slice(0, 10) !== value) return null;
  return utcMidnight;
}

function bangkokDateStart(utcMidnight: Date, daysAfter = 0): Date {
  // The preceding UTC noon is on the preceding Bangkok evening. Advance its
  // local clock to the day boundary using Bangkok's offset on that evening.
  const previousEvening = utcMidnight.getTime() + (daysAfter - 0.5) * MILLISECONDS_PER_DAY;
  const [hours, minutes, seconds] = bangkokClock.format(previousEvening).split(':').map(Number);
  const elapsedMilliseconds = ((hours * 60 + minutes) * 60 + seconds) * 1000;
  return new Date(previousEvening + MILLISECONDS_PER_DAY - elapsedMilliseconds);
}

export function parseBangkokDateRange(from: string | null, through: string | null) {
  const firstDay = parseCalendarDate(from);
  const lastDay = parseCalendarDate(through);
  if (firstDay === null || lastDay === null || (firstDay && lastDay && firstDay > lastDay)) return null;

  return {
    start: firstDay && bangkokDateStart(firstDay),
    endExclusive: lastDay && bangkokDateStart(lastDay, 1),
    // Count calendar dates independently of any change to Bangkok's UTC offset.
    dayCount: firstDay && lastDay ? (lastDay.getTime() - firstDay.getTime()) / MILLISECONDS_PER_DAY + 1 : undefined,
  };
}

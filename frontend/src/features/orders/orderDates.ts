const millisecondsPerDay = 24 * 60 * 60 * 1000;

function calendarDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith('0000-') &&
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export function dateRangeError(from: string, through: string, hasInvalidInput: boolean, maxDays?: number) {
  if (maxDays && (!from || !through)) return 'Enter both order placement dates.';
  if (hasInvalidInput) return 'Enter valid dates.';
  const first = from ? calendarDate(from) : null;
  const last = through ? calendarDate(through) : null;
  if ((from && !first) || (through && !last)) return 'Enter valid dates.';
  if (first && last) {
    if (first > last) return 'The from date must be on or before the through date.';
    if (maxDays && (last.getTime() - first.getTime()) / millisecondsPerDay + 1 > maxDays) {
      return `Choose a period of up to ${maxDays} calendar days.`;
    }
  }
  return '';
}

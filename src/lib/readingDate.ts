/** Only the calculation of "today" depends on a time zone. Day arithmetic
 * uses calendar dates in UTC so daylight saving changes cannot shift a date. */
export function getTodayInPacific(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isReadingDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function formatReadingDate(date: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC", month: "long", day: "numeric", year: "numeric",
  }).format(new Date(date + "T00:00:00Z"));
}

function shiftDate(date: string, days: number): string {
  const parsed = new Date(date + "T00:00:00Z");
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

export function readingCalendar(today = getTodayInPacific()) {
  const min = "2024-01-01";
  const max = shiftDate(today, 14);
  const includes = (value: string) => isReadingDate(value) && value >= min && value <= max;

  function adjacent(date: string) {
    if (!includes(date)) return {};
    return {
      previous: date > min ? shiftDate(date, -1) : undefined,
      next: date < max ? shiftDate(date, 1) : undefined,
    };
  }
  return { today, min, max, includes, adjacent };
}

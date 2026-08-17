import { PeriodType } from '../models';

export const PERIOD_TYPES: PeriodType[] = ['DAY', 'WEEK', 'MONTH', 'QUARTER', 'YEAR'];

export const PERIOD_LABEL: Record<PeriodType, string> = {
  DAY: 'Dag',
  WEEK: 'Week',
  MONTH: 'Maand',
  QUARTER: 'Kwartaal',
  YEAR: 'Jaar',
};

/** How far back each period type can be stepped, matching the design. */
export const PERIOD_DEPTH: Record<PeriodType, number> = {
  DAY: 400,
  WEEK: 70,
  MONTH: 36,
  QUARTER: 16,
  YEAR: 6,
};

const MONTHS = [
  'januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december',
];
const WEEKDAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const QUARTER_MONTHS: Record<number, string> = {
  1: 'januari – maart',
  2: 'april – juni',
  3: 'juli – september',
  4: 'oktober – december',
};

export const WEEKDAY_INITIALS = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Monday-first, as in the design and in the server's ISO week handling. */
export function startOfWeek(date: Date): Date {
  const start = startOfDay(date);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

/** Whole days between two dates, immune to daylight saving shifts. */
export function daysBetween(later: Date, earlier: Date): number {
  const a = Date.UTC(later.getFullYear(), later.getMonth(), later.getDate());
  const b = Date.UTC(earlier.getFullYear(), earlier.getMonth(), earlier.getDate());
  return Math.round((a - b) / 86_400_000);
}

export function isoWeekNumber(date: Date): number {
  const thursday = startOfWeek(date);
  thursday.setDate(thursday.getDate() + 3);
  const jan4 = new Date(thursday.getFullYear(), 0, 4);
  return 1 + Math.round(daysBetween(thursday, startOfWeek(jan4)) / 7);
}

export function quarterOf(date: Date): number {
  return Math.floor(date.getMonth() / 3) + 1;
}

export interface PeriodRange {
  start: Date;
  endExclusive: Date;
}

/** Must agree with PeriodRange.of on the server, or online and offline totals drift. */
export function periodRange(type: PeriodType, offset: number, today: Date): PeriodRange {
  const back = Math.max(0, offset);
  switch (type) {
    case 'DAY': {
      const start = startOfDay(today);
      start.setDate(start.getDate() - back);
      return { start, endExclusive: addDays(start, 1) };
    }
    case 'WEEK': {
      const start = startOfWeek(today);
      start.setDate(start.getDate() - back * 7);
      return { start, endExclusive: addDays(start, 7) };
    }
    case 'MONTH': {
      const start = new Date(today.getFullYear(), today.getMonth() - back, 1);
      return { start, endExclusive: new Date(start.getFullYear(), start.getMonth() + 1, 1) };
    }
    case 'QUARTER': {
      const firstMonth = Math.floor(today.getMonth() / 3) * 3;
      const start = new Date(today.getFullYear(), firstMonth - back * 3, 1);
      return { start, endExclusive: new Date(start.getFullYear(), start.getMonth() + 3, 1) };
    }
    case 'YEAR': {
      const start = new Date(today.getFullYear() - back, 0, 1);
      return { start, endExclusive: new Date(start.getFullYear() + 1, 0, 1) };
    }
  }
}

export function periodLabel(type: PeriodType, offset: number, today: Date): string {
  const { start, endExclusive } = periodRange(type, offset, today);
  const current = Math.max(0, offset) === 0;
  switch (type) {
    case 'DAY': {
      const label = `${WEEKDAYS[start.getDay()]} ${start.getDate()} ${MONTHS[start.getMonth()]} ${start.getFullYear()}`;
      return current ? `Vandaag · ${label}` : label;
    }
    case 'WEEK': {
      const end = addDays(endExclusive, -1);
      const label =
        `Week ${isoWeekNumber(start)} · ${start.getDate()} ${MONTHS[start.getMonth()].slice(0, 3)}` +
        ` – ${end.getDate()} ${MONTHS[end.getMonth()].slice(0, 3)} ${end.getFullYear()}`;
      return current ? `${label} (huidig)` : label;
    }
    case 'MONTH': {
      const name = MONTHS[start.getMonth()];
      const label = `${name.charAt(0).toUpperCase()}${name.slice(1)} ${start.getFullYear()}`;
      return current ? `${label} (huidig)` : label;
    }
    case 'QUARTER': {
      const quarter = quarterOf(start);
      const label = `Q${quarter} ${start.getFullYear()} · ${QUARTER_MONTHS[quarter]}`;
      return current ? `${label} (huidig)` : label;
    }
    case 'YEAR': {
      const label = `Boekjaar ${start.getFullYear()}`;
      return current ? `${label} (huidig)` : label;
    }
  }
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

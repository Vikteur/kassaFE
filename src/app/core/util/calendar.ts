import { PeriodType } from '../models';
import {
  PERIOD_DEPTH,
  WEEKDAY_INITIALS,
  daysBetween,
  quarterOf,
  startOfDay,
  startOfWeek,
} from './periods';

export interface DayCell {
  blank: boolean;
  label: string;
  offset: number;
  disabled: boolean;
  selected: boolean;
}

export interface BlockCell {
  label: string;
  offset: number;
  disabled: boolean;
  selected: boolean;
}

export interface CalendarCursor {
  year: number;
  month: number;
}

export interface CalendarView {
  mode: 'day' | 'block';
  title: string;
  canPrev: boolean;
  canNext: boolean;
  weekDays: string[];
  days: DayCell[];
  blocks: BlockCell[];
  blockColumns: number;
}

const MONTH_TITLES = [
  'Januari', 'Februari', 'Maart', 'April', 'Mei', 'Juni',
  'Juli', 'Augustus', 'September', 'Oktober', 'November', 'December',
];
const MONTH_SHORT = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/**
 * Builds the popover calendar. Day and week pick from a month grid; month,
 * quarter and year pick from a block grid. Future periods are always disabled --
 * there is nothing to report on yet.
 */
export function calendarView(
  type: PeriodType,
  offset: number,
  cursor: CalendarCursor,
  today: Date,
): CalendarView {
  return type === 'DAY' || type === 'WEEK'
    ? monthGrid(type, offset, cursor, today)
    : blockGrid(type, offset, cursor, today);
}

/** Where the calendar should open when the period type changes. */
export function cursorFor(type: PeriodType, offset: number, today: Date): CalendarCursor {
  if (type === 'DAY' || type === 'WEEK') {
    const start = type === 'DAY' ? addDays(startOfDay(today), -offset) : addDays(startOfWeek(today), -offset * 7);
    return { year: start.getFullYear(), month: start.getMonth() };
  }
  if (type === 'MONTH') {
    const start = new Date(today.getFullYear(), today.getMonth() - offset, 1);
    return { year: start.getFullYear(), month: start.getMonth() };
  }
  if (type === 'QUARTER') {
    const start = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3 - offset * 3, 1);
    return { year: start.getFullYear(), month: start.getMonth() };
  }
  return { year: today.getFullYear(), month: 0 };
}

export function stepCursor(type: PeriodType, cursor: CalendarCursor, direction: -1 | 1): CalendarCursor {
  if (type === 'DAY' || type === 'WEEK') {
    const month = cursor.month + direction;
    if (month < 0) return { year: cursor.year - 1, month: 11 };
    if (month > 11) return { year: cursor.year + 1, month: 0 };
    return { year: cursor.year, month };
  }
  return { year: cursor.year + direction, month: cursor.month };
}

function monthGrid(
  type: PeriodType,
  offset: number,
  cursor: CalendarCursor,
  today: Date,
): CalendarView {
  const first = new Date(cursor.year, cursor.month, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const selectedWeekStart = addDays(startOfWeek(today), -offset * 7);
  const depth = PERIOD_DEPTH[type];

  const days: DayCell[] = [];
  for (let i = 0; i < lead; i++) {
    days.push({ blank: true, label: '', offset: -1, disabled: true, selected: false });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(cursor.year, cursor.month, day);
    const dayOffset = daysBetween(startOfDay(today), date);
    const weekOffset = Math.round(daysBetween(startOfWeek(today), startOfWeek(date)) / 7);
    const cellOffset = type === 'DAY' ? dayOffset : weekOffset;
    const selected =
      type === 'DAY'
        ? dayOffset === offset
        : startOfWeek(date).getTime() === selectedWeekStart.getTime();
    days.push({
      blank: false,
      label: String(day),
      offset: cellOffset,
      disabled: cellOffset < 0 || cellOffset >= depth,
      selected,
    });
  }

  return {
    mode: 'day',
    title: `${MONTH_TITLES[cursor.month]} ${cursor.year}`,
    canPrev: true,
    canNext: cursor.year < today.getFullYear() || cursor.month < today.getMonth(),
    weekDays: WEEKDAY_INITIALS,
    days,
    blocks: [],
    blockColumns: 7,
  };
}

function blockGrid(
  type: PeriodType,
  offset: number,
  cursor: CalendarCursor,
  today: Date,
): CalendarView {
  const depth = PERIOD_DEPTH[type];
  const blocks: BlockCell[] = [];
  let title = String(cursor.year);
  let columns = 3;
  let canNext = cursor.year < today.getFullYear();
  let canPrev = true;

  if (type === 'MONTH') {
    for (let month = 0; month < 12; month++) {
      const cellOffset = (today.getFullYear() - cursor.year) * 12 + (today.getMonth() - month);
      blocks.push(cell(MONTH_SHORT[month], cellOffset, offset, depth));
    }
  } else if (type === 'QUARTER') {
    columns = 2;
    const currentQuarter = quarterOf(today);
    for (let quarter = 1; quarter <= 4; quarter++) {
      const cellOffset = (today.getFullYear() - cursor.year) * 4 + (currentQuarter - quarter);
      blocks.push(cell(`Q${quarter}`, cellOffset, offset, depth));
    }
  } else {
    title = 'Boekjaren';
    canNext = false;
    canPrev = false;
    for (let index = 0; index < depth; index++) {
      blocks.push(cell(String(today.getFullYear() - index), index, offset, depth));
    }
  }

  return {
    mode: 'block',
    title,
    canPrev,
    canNext,
    weekDays: [],
    days: [],
    blocks,
    blockColumns: columns,
  };
}

function cell(label: string, cellOffset: number, selectedOffset: number, depth: number): BlockCell {
  return {
    label,
    offset: cellOffset,
    disabled: cellOffset < 0 || cellOffset >= depth,
    selected: cellOffset === selectedOffset,
  };
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

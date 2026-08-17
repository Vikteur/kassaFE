import { PERIOD_DEPTH, isoWeekNumber, periodLabel, periodRange, startOfWeek } from './periods';

const MONDAY_17_AUG_2026 = new Date(2026, 7, 17);

describe('periodRange', () => {
  it('walks back one day at a time', () => {
    const range = periodRange('DAY', 7, MONDAY_17_AUG_2026);
    expect(range.start).toEqual(new Date(2026, 7, 10));
    expect(range.endExclusive).toEqual(new Date(2026, 7, 11));
  });

  it('starts weeks on Monday even when today is Sunday', () => {
    const range = periodRange('WEEK', 0, new Date(2026, 7, 23));
    expect(range.start).toEqual(new Date(2026, 7, 17));
    expect(range.endExclusive).toEqual(new Date(2026, 7, 24));
  });

  it('crosses the year boundary when stepping months back', () => {
    const range = periodRange('MONTH', 9, MONDAY_17_AUG_2026);
    expect(range.start).toEqual(new Date(2025, 10, 1));
    expect(range.endExclusive).toEqual(new Date(2025, 11, 1));
  });

  it('snaps a quarter to the quarter containing today', () => {
    const range = periodRange('QUARTER', 0, MONDAY_17_AUG_2026);
    expect(range.start).toEqual(new Date(2026, 6, 1));
    expect(range.endExclusive).toEqual(new Date(2026, 9, 1));
  });

  it('covers a full calendar year', () => {
    const range = periodRange('YEAR', 2, MONDAY_17_AUG_2026);
    expect(range.start).toEqual(new Date(2024, 0, 1));
    expect(range.endExclusive).toEqual(new Date(2025, 0, 1));
  });

  it('clamps negative offsets so the future is unreachable', () => {
    expect(periodRange('DAY', -3, MONDAY_17_AUG_2026)).toEqual(
      periodRange('DAY', 0, MONDAY_17_AUG_2026),
    );
  });
});

describe('isoWeekNumber', () => {
  it('numbers weeks the ISO way', () => {
    expect(isoWeekNumber(new Date(2026, 0, 1))).toBe(1);
    expect(isoWeekNumber(MONDAY_17_AUG_2026)).toBe(34);
  });

  it('puts a Sunday in the week that started the Monday before', () => {
    expect(startOfWeek(new Date(2026, 7, 23))).toEqual(MONDAY_17_AUG_2026);
    expect(isoWeekNumber(new Date(2026, 7, 23))).toBe(34);
  });
});

describe('periodLabel', () => {
  it('marks the current day as today', () => {
    expect(periodLabel('DAY', 0, MONDAY_17_AUG_2026)).toBe('Vandaag · maandag 17 augustus 2026');
  });

  it('drops the today prefix once you step back', () => {
    expect(periodLabel('DAY', 1, MONDAY_17_AUG_2026)).toBe('zondag 16 augustus 2026');
  });

  it('spells out a week with its range', () => {
    expect(periodLabel('WEEK', 0, MONDAY_17_AUG_2026)).toBe('Week 34 · 17 aug – 23 aug 2026 (huidig)');
  });

  it('capitalises the month', () => {
    expect(periodLabel('MONTH', 0, MONDAY_17_AUG_2026)).toBe('Augustus 2026 (huidig)');
  });

  it('names the months in a quarter', () => {
    expect(periodLabel('QUARTER', 0, MONDAY_17_AUG_2026)).toBe('Q3 2026 · juli – september (huidig)');
  });

  it('calls a year a boekjaar', () => {
    expect(periodLabel('YEAR', 1, MONDAY_17_AUG_2026)).toBe('Boekjaar 2025');
  });
});

describe('PERIOD_DEPTH', () => {
  it('bounds how far back each period type can be stepped', () => {
    expect(PERIOD_DEPTH.DAY).toBe(400);
    expect(PERIOD_DEPTH.YEAR).toBe(6);
  });
});

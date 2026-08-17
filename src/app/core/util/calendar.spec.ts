import { calendarView, cursorFor, stepCursor } from './calendar';

const MONDAY_17_AUG_2026 = new Date(2026, 7, 17);

describe('calendarView (day mode)', () => {
  it('lays August 2026 out Monday first', () => {
    const view = calendarView('DAY', 0, { year: 2026, month: 7 }, MONDAY_17_AUG_2026);
    expect(view.mode).toBe('day');
    expect(view.weekDays[0]).toBe('ma');
    // 1 August 2026 is a Saturday, so five blanks lead the grid.
    expect(view.days.filter((cell) => cell.blank).length).toBe(5);
    expect(view.days.filter((cell) => !cell.blank).length).toBe(31);
  });

  it('marks today as selected and the future as unreachable', () => {
    const view = calendarView('DAY', 0, { year: 2026, month: 7 }, MONDAY_17_AUG_2026);
    const days = view.days.filter((cell) => !cell.blank);
    expect(days[16].label).toBe('17');
    expect(days[16].selected).toBe(true);
    expect(days[17].disabled).toBe(true);
    expect(days[15].disabled).toBe(false);
  });

  it('selects a whole week at once in week mode', () => {
    const view = calendarView('WEEK', 0, { year: 2026, month: 7 }, MONDAY_17_AUG_2026);
    const selected = view.days.filter((cell) => !cell.blank && cell.selected);
    expect(selected.map((cell) => cell.label)).toEqual(['17', '18', '19', '20', '21', '22', '23']);
  });

  it('will not page forward past the current month', () => {
    expect(calendarView('DAY', 0, { year: 2026, month: 7 }, MONDAY_17_AUG_2026).canNext).toBe(false);
    expect(calendarView('DAY', 0, { year: 2026, month: 6 }, MONDAY_17_AUG_2026).canNext).toBe(true);
  });
});

describe('calendarView (block mode)', () => {
  it('offers twelve months of the browsed year', () => {
    const view = calendarView('MONTH', 0, { year: 2026, month: 7 }, MONDAY_17_AUG_2026);
    expect(view.mode).toBe('block');
    expect(view.blocks.length).toBe(12);
    expect(view.blocks[7].selected).toBe(true);
    expect(view.blocks[8].disabled).toBe(true);
  });

  it('offers four quarters', () => {
    const view = calendarView('QUARTER', 0, { year: 2026, month: 6 }, MONDAY_17_AUG_2026);
    expect(view.blocks.map((block) => block.label)).toEqual(['Q1', 'Q2', 'Q3', 'Q4']);
    expect(view.blocks[2].selected).toBe(true);
    expect(view.blocks[3].disabled).toBe(true);
  });

  it('lists fiscal years without paging', () => {
    const view = calendarView('YEAR', 1, { year: 2026, month: 0 }, MONDAY_17_AUG_2026);
    expect(view.title).toBe('Boekjaren');
    expect(view.canPrev).toBe(false);
    expect(view.canNext).toBe(false);
    expect(view.blocks[1].label).toBe('2025');
    expect(view.blocks[1].selected).toBe(true);
  });
});

describe('cursor', () => {
  it('opens on the month holding the selected period', () => {
    expect(cursorFor('DAY', 40, MONDAY_17_AUG_2026)).toEqual({ year: 2026, month: 6 });
    expect(cursorFor('MONTH', 9, MONDAY_17_AUG_2026)).toEqual({ year: 2025, month: 10 });
  });

  it('rolls over the year when paging months', () => {
    expect(stepCursor('DAY', { year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
    expect(stepCursor('DAY', { year: 2025, month: 11 }, 1)).toEqual({ year: 2026, month: 0 });
  });

  it('pages by year in block mode', () => {
    expect(stepCursor('MONTH', { year: 2026, month: 7 }, -1)).toEqual({ year: 2025, month: 7 });
  });
});

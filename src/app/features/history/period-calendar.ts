import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { PeriodType } from '../../core/models';
import { Icon } from '../../core/ui/icon';
import { CalendarCursor, calendarView, cursorFor, stepCursor } from '../../core/util/calendar';

/**
 * The popover picker from the design: a Monday-first month grid for day and week,
 * a block grid for month, quarter and year. Future periods are never selectable.
 */
@Component({
  selector: 'app-period-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './period-calendar.html',
  styleUrl: './period-calendar.scss',
})
export class PeriodCalendar {
  readonly period = input.required<PeriodType>();
  readonly offset = input.required<number>();
  readonly picked = output<number>();

  private readonly today = new Date();

  /** Follows the selection, but the user can browse away from it. */
  protected readonly cursor = linkedSignal<
    { period: PeriodType; offset: number },
    CalendarCursor
  >({
    source: () => ({ period: this.period(), offset: this.offset() }),
    computation: (source) => cursorFor(source.period, source.offset, this.today),
  });

  protected readonly view = computed(() =>
    calendarView(this.period(), this.offset(), this.cursor(), this.today),
  );

  protected prev(): void {
    this.cursor.update((cursor) => stepCursor(this.period(), cursor, -1));
  }

  protected next(): void {
    this.cursor.update((cursor) => stepCursor(this.period(), cursor, 1));
  }

  protected pick(offset: number, disabled: boolean): void {
    if (!disabled) this.picked.emit(Math.max(0, offset));
  }
}

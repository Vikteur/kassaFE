import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';

import { PeriodType } from '../../core/models';
import { ReportResult, ReportSource } from '../../core/reports/report-source';
import { Connectivity } from '../../core/sync/connectivity';
import { EurPipe } from '../../core/ui/eur.pipe';
import { Icon } from '../../core/ui/icon';
import { Viewport } from '../../core/ui/viewport';
import { downloadCsv, reportFilename, reportToCsv } from '../../core/util/csv';
import { eur } from '../../core/util/money';
import { PERIOD_DEPTH, PERIOD_LABEL, PERIOD_TYPES, periodLabel } from '../../core/util/periods';
import { MailDialog, MailDialogData } from './mail-dialog';
import { PeriodCalendar } from './period-calendar';

@Component({
  selector: 'app-history-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EurPipe, Icon, PeriodCalendar],
  templateUrl: './history-page.html',
  styleUrl: './history-page.scss',
})
export class HistoryPage {
  private readonly source = inject(ReportSource);
  private readonly dialog = inject(MatDialog);
  protected readonly viewport = inject(Viewport);
  protected readonly connectivity = inject(Connectivity);

  protected readonly periodTypes = PERIOD_TYPES;
  protected readonly periodNames = PERIOD_LABEL;

  protected readonly period = signal<PeriodType>('DAY');
  protected readonly offset = signal(0);
  protected readonly calendarOpen = signal(false);
  protected readonly loading = signal(false);
  protected readonly result = signal<ReportResult | null>(null);

  private readonly today = new Date();
  private sequence = 0;

  protected readonly rangeLabel = computed(() =>
    periodLabel(this.period(), this.offset(), this.today),
  );
  protected readonly canNewer = computed(() => this.offset() > 0);
  protected readonly canOlder = computed(() => this.offset() < PERIOD_DEPTH[this.period()] - 1);

  protected readonly stats = computed(() => {
    const report = this.result()?.report;
    if (!report) return [];
    const perTransaction =
      report.stats.transactions > 0
        ? Math.round(report.stats.revenueCents / report.stats.transactions)
        : 0;
    return [
      { label: 'Omzet', value: report.stats.revenueCents, money: true, hint: 'incl. btw' },
      {
        label: 'Transacties',
        value: report.stats.transactions,
        money: false,
        hint: `gemiddeld ${eur(perTransaction)} per bon`,
      },
      {
        label: 'Verkochte artikelen',
        value: report.stats.qty,
        money: false,
        hint: `${report.rows.length} verschillende artikelen`,
      },
    ];
  });

  constructor() {
    effect(() => {
      const period = this.period();
      const offset = this.offset();
      // Reconnecting should replace the device-only numbers with the shop's.
      this.connectivity.online();
      void this.load(period, offset);
    });
  }

  protected selectPeriod(event: Event): void {
    this.period.set((event.target as HTMLSelectElement).value as PeriodType);
    this.offset.set(0);
    this.calendarOpen.set(false);
  }

  protected newer(): void {
    this.offset.update((value) => Math.max(0, value - 1));
  }

  protected older(): void {
    this.offset.update((value) => Math.min(PERIOD_DEPTH[this.period()] - 1, value + 1));
  }

  protected toggleCalendar(): void {
    this.calendarOpen.update((open) => !open);
  }

  protected pickOffset(offset: number): void {
    this.offset.set(offset);
    this.calendarOpen.set(false);
  }

  /** Built on the device, so the export works with the network down. */
  protected exportCsv(): void {
    const report = this.result()?.report;
    if (!report) return;
    downloadCsv(reportFilename(report.period, report.from), reportToCsv(report));
  }

  protected openMail(): void {
    const report = this.result()?.report;
    if (!report) return;
    this.dialog.open<MailDialog, MailDialogData>(MailDialog, {
      panelClass: 'kassa-dialog',
      width: '440px',
      maxWidth: '94vw',
      data: {
        filename: reportFilename(report.period, report.from),
        periodLabel: this.rangeLabel(),
        revenueCents: report.stats.revenueCents,
      },
    });
  }

  private async load(period: PeriodType, offset: number): Promise<void> {
    const token = ++this.sequence;
    this.loading.set(true);
    try {
      const result = await this.source.load(period, offset);
      // A slower earlier request must not overwrite a newer answer.
      if (token !== this.sequence) return;
      this.result.set(result);
    } finally {
      if (token === this.sequence) this.loading.set(false);
    }
  }
}

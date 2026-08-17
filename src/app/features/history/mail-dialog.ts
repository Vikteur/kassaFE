import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { EurPipe } from '../../core/ui/eur.pipe';
import { Toast } from '../../core/ui/toast';

export interface MailDialogData {
  filename: string;
  periodLabel: string;
  revenueCents: number;
}

/**
 * Sending is not wired up yet, so the dialog says so plainly. Showing a
 * "verzonden" toast for a financial report that never left the device would be
 * worse than showing nothing.
 */
@Component({
  selector: 'app-mail-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EurPipe],
  templateUrl: './mail-dialog.html',
  styleUrl: './mail-dialog.scss',
})
export class MailDialog {
  private readonly ref = inject(MatDialogRef<MailDialog>);
  private readonly toast = inject(Toast);

  protected readonly data = inject<MailDialogData>(MAT_DIALOG_DATA);
  protected readonly to = signal('boekhouding@vespardennes.be');

  protected setTo(event: Event): void {
    this.to.set((event.target as HTMLInputElement).value);
  }

  protected send(): void {
    this.toast.warn('E-mailverzending is nog niet geactiveerd - gebruik voorlopig de export');
    this.ref.close();
  }

  protected cancel(): void {
    this.ref.close();
  }
}

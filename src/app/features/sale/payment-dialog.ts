import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';

import { PaymentMethod } from '../../core/models';
import { PosStore } from '../../core/store/pos-store';
import { SyncService } from '../../core/sync/sync.service';
import { EurPipe } from '../../core/ui/eur.pipe';
import { Icon } from '../../core/ui/icon';
import { parseAmountToCents } from '../../core/util/money';

type Step = 'method' | 'cash' | 'card' | 'done';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'] as const;
const QUICK_CASH = [500, 1000, 2000, 5000];

/**
 * The whole payment flow in one dialog: choose a method, count the cash or wait
 * for the terminal, then confirm. Completing a sale writes locally and queues --
 * it never waits on the network, because the customer is standing there.
 */
@Component({
  selector: 'app-payment-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EurPipe, Icon],
  templateUrl: './payment-dialog.html',
  styleUrl: './payment-dialog.scss',
})
export class PaymentDialog {
  private readonly ref = inject(MatDialogRef<PaymentDialog, boolean>);
  private readonly store = inject(PosStore);
  private readonly sync = inject(SyncService);

  protected readonly keys = KEYS;
  protected readonly quickCash = QUICK_CASH;

  protected readonly step = signal<Step>('method');
  protected readonly busy = signal(false);
  protected readonly cashInput = signal('');

  protected readonly totalCents = this.store.cartTotalCents;
  protected readonly receivedCents = computed(() => parseAmountToCents(this.cashInput()));
  protected readonly changeCents = computed(() =>
    Math.max(0, this.receivedCents() - this.totalCents()),
  );
  protected readonly canFinishCash = computed(
    () => this.totalCents() > 0 && this.receivedCents() >= this.totalCents(),
  );

  /** Snapshotted at completion: the basket is only emptied after the dialog closes. */
  protected readonly paidCents = signal(0);
  protected readonly paidMethod = signal<PaymentMethod>('CARD');
  protected readonly paidChangeCents = signal(0);
  protected readonly hasChange = computed(
    () => this.paidMethod() === 'CASH' && this.paidChangeCents() > 0,
  );

  protected chooseCash(): void {
    this.step.set('cash');
  }

  protected chooseCard(): void {
    this.step.set('card');
  }

  protected press(key: string): void {
    this.cashInput.update((value) => (key === 'del' ? value.slice(0, -1) : value + key));
  }

  protected setQuickCash(cents: number): void {
    this.cashInput.set((cents / 100).toFixed(2).replace('.', ','));
  }

  protected onCashInput(event: Event): void {
    this.cashInput.set((event.target as HTMLInputElement).value);
  }

  protected async finishCash(): Promise<void> {
    await this.complete('CASH', this.receivedCents(), this.changeCents());
  }

  protected async finishCard(): Promise<void> {
    await this.complete('CARD', null, 0);
  }

  protected cancel(): void {
    this.ref.close(false);
  }

  protected newOrder(): void {
    this.ref.close(true);
  }

  private async complete(
    method: PaymentMethod,
    receivedCents: number | null,
    changeCents: number,
  ): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      this.paidCents.set(this.totalCents());
      await this.store.completeSale(method, receivedCents, changeCents);
      this.paidMethod.set(method);
      this.paidChangeCents.set(changeCents);
      this.step.set('done');
      // Fire and forget: if the network is down the sale is already safe on disk.
      void this.sync.syncNow();
    } finally {
      this.busy.set(false);
    }
  }
}

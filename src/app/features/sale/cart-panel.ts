import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { PosStore } from '../../core/store/pos-store';
import { EurPipe } from '../../core/ui/eur.pipe';
import { Icon } from '../../core/ui/icon';
import { vatIncludedIn } from '../../core/util/money';
import { Checkout } from './checkout';

/**
 * The basket. Rendered as the fixed aside on a desk and inside the bottom sheet
 * on a phone -- same numbers, same actions, one implementation.
 */
@Component({
  selector: 'app-cart-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EurPipe, Icon],
  templateUrl: './cart-panel.html',
  styleUrl: './cart-panel.scss',
})
export class CartPanel {
  readonly variant = input<'aside' | 'sheet'>('aside');
  readonly closed = output<void>();

  protected readonly store = inject(PosStore);
  private readonly checkout = inject(Checkout);

  protected readonly totalCents = this.store.cartTotalCents;
  protected readonly vatCents = computed(() => vatIncludedIn(this.totalCents()));
  protected readonly countLabel = computed(() => `${this.store.cartCount()} artikel(en)`);

  protected startCheckout(): void {
    void this.checkout.start();
  }
}

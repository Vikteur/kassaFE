import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { PosStore } from '../../core/store/pos-store';
import { EurPipe } from '../../core/ui/eur.pipe';
import { Viewport } from '../../core/ui/viewport';
import { CartPanel } from './cart-panel';
import { Checkout } from './checkout';

const ALL = 'all';

@Component({
  selector: 'app-sale-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CartPanel, EurPipe],
  templateUrl: './sale-page.html',
  styleUrl: './sale-page.scss',
})
export class SalePage {
  protected readonly store = inject(PosStore);
  protected readonly viewport = inject(Viewport);
  private readonly checkout = inject(Checkout);

  protected readonly activeCategoryId = signal<string>(ALL);

  protected readonly tabs = computed(() => {
    const items = this.store.liveItems();
    const active = this.activeCategoryId();
    return [
      { id: ALL, label: 'Alles', count: items.length, active: active === ALL },
      ...this.store.liveCategories().map((category) => ({
        id: category.id,
        label: category.name,
        count: items.filter((item) => item.categoryId === category.id).length,
        active: active === category.id,
      })),
    ];
  });

  protected readonly tiles = computed(() => {
    const active = this.activeCategoryId();
    const inCart = new Map(this.store.cart().map((line) => [line.itemId, line.qty]));
    return this.store
      .liveItems()
      .filter((item) => active === ALL || item.categoryId === active)
      .map((item) => ({ item, qty: inCart.get(item.id) ?? 0 }));
  });

  /** The sticky bar only makes sense on a phone, where the basket is hidden. */
  protected readonly showCartBar = computed(
    () => this.viewport.isMobile() && this.store.cartCount() > 0,
  );

  protected selectCategory(id: string): void {
    this.activeCategoryId.set(id);
  }

  protected add(itemId: string): void {
    this.store.addToCart(itemId);
  }

  protected openCart(): void {
    void this.checkout.openCart();
  }

  protected startCheckout(): void {
    void this.checkout.start();
  }
}

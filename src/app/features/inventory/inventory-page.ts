import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';

import { Item } from '../../core/models';
import { PosStore } from '../../core/store/pos-store';
import { EurPipe } from '../../core/ui/eur.pipe';
import { Icon } from '../../core/ui/icon';
import { Viewport } from '../../core/ui/viewport';
import { CategoryDialog } from './category-dialog';
import { ItemDialog, ItemDialogData } from './item-dialog';

/** Below this the row is flagged, matching the prototype's default. */
const LOW_STOCK_THRESHOLD = 10;

@Component({
  selector: 'app-inventory-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EurPipe, Icon],
  templateUrl: './inventory-page.html',
  styleUrl: './inventory-page.scss',
})
export class InventoryPage {
  protected readonly store = inject(PosStore);
  protected readonly viewport = inject(Viewport);
  private readonly dialog = inject(MatDialog);

  protected readonly confirmingId = signal<string | null>(null);

  protected readonly summary = computed(() => {
    const items = this.store.liveItems();
    const categories = this.store.liveCategories();
    const units = items.reduce((total, item) => total + item.stock, 0);
    return `${items.length} artikelen in ${categories.length} categorieën · ${units} stuks op voorraad`;
  });

  protected readonly groups = computed(() => {
    const items = this.store.liveItems();
    return this.store.liveCategories().map((category) => {
      const own = items.filter((item) => item.categoryId === category.id);
      return {
        category,
        items: own.map((item) => ({ item, low: item.stock <= LOW_STOCK_THRESHOLD })),
        meta: `${own.length} artikelen · ${own.reduce((total, item) => total + item.stock, 0)} stuks`,
      };
    });
  });

  protected addItem(categoryId: string): void {
    this.dialog.open<ItemDialog, ItemDialogData, boolean>(ItemDialog, {
      panelClass: 'kassa-dialog',
      width: '440px',
      maxWidth: '94vw',
      data: { item: null, categoryId },
    });
  }

  protected editItem(item: Item): void {
    this.dialog.open<ItemDialog, ItemDialogData, boolean>(ItemDialog, {
      panelClass: 'kassa-dialog',
      width: '440px',
      maxWidth: '94vw',
      data: { item, categoryId: item.categoryId },
    });
  }

  protected manageCategories(): void {
    this.dialog.open(CategoryDialog, {
      panelClass: 'kassa-dialog',
      width: '460px',
      maxWidth: '94vw',
    });
  }

  protected step(item: Item, delta: number): void {
    void this.store.setStock(item.id, item.stock + delta);
  }

  protected setStock(item: Item, event: Event): void {
    const raw = (event.target as HTMLInputElement).value.replace(/[^0-9]/g, '');
    void this.store.setStock(item.id, Number.parseInt(raw, 10) || 0);
  }

  protected askRemove(id: string): void {
    this.confirmingId.set(id);
  }

  protected cancelRemove(): void {
    this.confirmingId.set(null);
  }

  protected async confirmRemove(id: string): Promise<void> {
    await this.store.deleteItem(id);
    this.confirmingId.set(null);
  }
}

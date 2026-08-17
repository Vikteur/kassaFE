import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { Item } from '../../core/models';
import { PosStore } from '../../core/store/pos-store';
import { Toast } from '../../core/ui/toast';
import { centsToInput, parseAmountToCents } from '../../core/util/money';

export interface ItemDialogData {
  /** Null when adding, otherwise the article being edited. */
  item: Item | null;
  /** Pre-selected category when adding from a category header. */
  categoryId: string;
}

@Component({
  selector: 'app-item-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './item-dialog.html',
  styleUrl: './item-dialog.scss',
})
export class ItemDialog {
  private readonly ref = inject(MatDialogRef<ItemDialog, boolean>);
  private readonly data = inject<ItemDialogData>(MAT_DIALOG_DATA);
  private readonly store = inject(PosStore);
  private readonly toast = inject(Toast);

  protected readonly categories = this.store.liveCategories;
  protected readonly isEdit = this.data.item !== null;
  protected readonly title = this.isEdit ? 'Artikel wijzigen' : 'Nieuw artikel';

  protected readonly name = signal(this.data.item?.name ?? '');
  protected readonly price = signal(this.data.item ? centsToInput(this.data.item.priceCents) : '');
  protected readonly stock = signal(String(this.data.item?.stock ?? 0));
  protected readonly categoryId = signal(this.data.item?.categoryId ?? this.data.categoryId);
  protected readonly saving = signal(false);

  protected setName(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  protected setPrice(event: Event): void {
    this.price.set((event.target as HTMLInputElement).value);
  }

  protected setStock(event: Event): void {
    this.stock.set((event.target as HTMLInputElement).value);
  }

  protected setCategory(event: Event): void {
    this.categoryId.set((event.target as HTMLSelectElement).value);
  }

  protected cancel(): void {
    this.ref.close(false);
  }

  protected async save(): Promise<void> {
    const name = this.name().trim();
    if (!name) {
      this.toast.show('Geef een naam in');
      return;
    }
    const categoryId = this.categoryId() || this.categories()[0]?.id;
    if (!categoryId) {
      this.toast.show('Maak eerst een categorie aan');
      return;
    }

    this.saving.set(true);
    const input = {
      categoryId,
      name,
      priceCents: parseAmountToCents(this.price()),
      stock: Math.max(0, Number.parseInt(this.stock(), 10) || 0),
    };
    try {
      if (this.data.item) await this.store.updateItem(this.data.item.id, input);
      else await this.store.createItem(input);
      this.toast.show('Artikel opgeslagen');
      this.ref.close(true);
    } finally {
      this.saving.set(false);
    }
  }
}

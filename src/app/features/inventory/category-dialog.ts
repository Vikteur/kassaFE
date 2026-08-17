import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';

import { PosStore } from '../../core/store/pos-store';
import { Icon } from '../../core/ui/icon';
import { Toast } from '../../core/ui/toast';

@Component({
  selector: 'app-category-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './category-dialog.html',
  styleUrl: './category-dialog.scss',
})
export class CategoryDialog {
  private readonly ref = inject(MatDialogRef<CategoryDialog>);
  private readonly store = inject(PosStore);
  private readonly toast = inject(Toast);

  protected readonly newName = signal('');
  protected readonly confirmingId = signal<string | null>(null);

  protected readonly rows = computed(() => {
    const items = this.store.liveItems();
    return this.store.liveCategories().map((category) => ({
      category,
      count: items.filter((item) => item.categoryId === category.id).length,
    }));
  });

  protected rename(id: string, event: Event): void {
    const name = (event.target as HTMLInputElement).value.trim();
    if (name) void this.store.renameCategory(id, name);
  }

  protected setNewName(event: Event): void {
    this.newName.set((event.target as HTMLInputElement).value);
  }

  protected async add(): Promise<void> {
    const name = this.newName().trim();
    if (!name) {
      this.toast.show('Geef een naam in');
      return;
    }
    await this.store.createCategory(name);
    this.newName.set('');
    this.toast.show('Categorie toegevoegd');
  }

  /**
   * Removing a category also retires its articles, so it asks first rather than
   * relying on an undo that does not exist offline.
   */
  protected askRemove(id: string): void {
    this.confirmingId.set(id);
  }

  protected cancelRemove(): void {
    this.confirmingId.set(null);
  }

  protected async confirmRemove(id: string): Promise<void> {
    await this.store.deleteCategory(id);
    this.confirmingId.set(null);
    this.toast.show('Categorie verwijderd');
  }

  protected close(): void {
    this.ref.close();
  }
}

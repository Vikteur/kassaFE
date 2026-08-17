import { Injectable, computed, effect, inject, signal } from '@angular/core';

import { KassaDb } from '../db/kassa-db';
import { Preferences } from '../db/preferences';
import {
  CartLine,
  Category,
  Employee,
  Item,
  OutboxKind,
  PaymentMethod,
  Sale,
  SaleLine,
  SaleRecord,
} from '../models';
import { Outbox } from '../sync/outbox';

const SALE_RETENTION_DAYS = 400;

export interface CartRow {
  item: Item;
  qty: number;
  lineTotalCents: number;
}

/**
 * Single source of truth for the register. Every mutation is applied to the
 * signals first, persisted to IndexedDB, then queued for the server -- in that
 * order, so the screen never waits on the network.
 *
 * Versions are bumped locally on each edit and the pre-bump value goes on the
 * queue. A chain of offline edits therefore replays as 1 -> 2 -> 3 on the server
 * instead of colliding with itself.
 */
@Injectable({ providedIn: 'root' })
export class PosStore {
  private readonly db = inject(KassaDb);
  private readonly outbox = inject(Outbox);
  private readonly prefs = inject(Preferences);

  readonly categories = signal<Category[]>([]);
  readonly items = signal<Item[]>([]);
  readonly employees = signal<Employee[]>([]);
  readonly employeeId = signal<string | null>(null);
  readonly cart = signal<CartLine[]>([]);
  readonly hydrated = signal(false);

  readonly liveCategories = computed(() =>
    this.categories()
      .filter((category) => !category.deleted)
      .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'nl')),
  );

  readonly liveItems = computed(() =>
    this.items()
      .filter((item) => !item.deleted)
      .sort((a, b) => a.name.localeCompare(b.name, 'nl')),
  );

  readonly currentEmployee = computed(
    () => this.employees().find((employee) => employee.id === this.employeeId()) ?? null,
  );

  readonly cartRows = computed<CartRow[]>(() => {
    const byId = new Map(this.items().map((item) => [item.id, item]));
    return this.cart()
      .map((line) => {
        const item = byId.get(line.itemId);
        return item ? { item, qty: line.qty, lineTotalCents: item.priceCents * line.qty } : null;
      })
      .filter((row): row is CartRow => row !== null);
  });

  readonly cartTotalCents = computed(() =>
    this.cartRows().reduce((total, row) => total + row.lineTotalCents, 0),
  );

  readonly cartCount = computed(() => this.cart().reduce((count, line) => count + line.qty, 0));

  constructor() {
    effect(() => {
      const lines = this.cart();
      if (this.hydrated()) this.prefs.cart = JSON.stringify(lines);
    });
    effect(() => {
      const id = this.employeeId();
      if (this.hydrated()) this.prefs.employeeId = id;
    });
  }

  // ---- boot ---------------------------------------------------------------

  async hydrate(): Promise<void> {
    const [categories, items, employees] = await Promise.all([
      this.db.getAll<Category>('categories'),
      this.db.getAll<Item>('items'),
      this.db.getAll<Employee>('employees'),
    ]);
    this.categories.set(categories);
    this.items.set(items);
    this.employees.set(employees);
    this.employeeId.set(this.prefs.employeeId ?? employees[0]?.id ?? null);
    this.cart.set(this.readStoredCart());
    await this.outbox.refresh();
    await this.pruneOldSales();
    this.hydrated.set(true);
  }

  // ---- server reconciliation ---------------------------------------------

  async applyCatalog(categories: Category[], items: Item[]): Promise<void> {
    if (categories.length) {
      this.categories.set(merge(this.categories(), categories));
      await this.db.putAll('categories', categories);
    }
    if (items.length) {
      this.items.set(merge(this.items(), items));
      await this.db.putAll('items', items);
    }
    this.dropCartLinesForMissingItems();
  }

  async applyEmployees(employees: Employee[]): Promise<void> {
    this.employees.set(employees);
    await this.db.putAll('employees', employees);
    if (!this.employees().some((employee) => employee.id === this.employeeId())) {
      this.employeeId.set(employees[0]?.id ?? null);
    }
  }

  /** Adopt a row the server says is newer, discarding the local view of it. */
  async adoptItem(item: Item): Promise<void> {
    this.items.set(merge(this.items(), [item]));
    await this.db.putAll('items', [item]);
    this.dropCartLinesForMissingItems();
  }

  async adoptCategory(category: Category): Promise<void> {
    this.categories.set(merge(this.categories(), [category]));
    await this.db.putAll('categories', [category]);
  }

  async markSaleSynced(id: string): Promise<void> {
    const sales = await this.db.getAll<SaleRecord>('sales');
    const stored = sales.find((sale) => sale.id === id);
    if (stored && !stored.synced) await this.db.put('sales', { ...stored, synced: true });
  }

  localSales(): Promise<SaleRecord[]> {
    return this.db.getAll<SaleRecord>('sales');
  }

  // ---- cart ---------------------------------------------------------------

  addToCart(itemId: string): void {
    this.cart.update((lines) => {
      const existing = lines.find((line) => line.itemId === itemId);
      return existing
        ? lines.map((line) => (line.itemId === itemId ? { ...line, qty: line.qty + 1 } : line))
        : [...lines, { itemId, qty: 1 }];
    });
  }

  bump(itemId: string, delta: number): void {
    this.cart.update((lines) =>
      lines
        .map((line) => (line.itemId === itemId ? { ...line, qty: line.qty + delta } : line))
        .filter((line) => line.qty > 0),
    );
  }

  clearCart(): void {
    this.cart.set([]);
  }

  // ---- checkout -----------------------------------------------------------

  /**
   * Records the sale locally and queues it. Deliberately does not await the
   * network: the customer is standing there.
   */
  async completeSale(
    paymentMethod: PaymentMethod,
    cashReceivedCents: number | null,
    changeCents: number | null,
  ): Promise<Sale> {
    const lines: SaleLine[] = this.cartRows().map((row) => ({
      id: crypto.randomUUID(),
      itemId: row.item.id,
      itemName: row.item.name,
      unitPriceCents: row.item.priceCents,
      qty: row.qty,
    }));
    const sale: Sale = {
      id: crypto.randomUUID(),
      employeeId: this.employeeId(),
      deviceId: this.prefs.deviceId,
      soldAt: new Date().toISOString(),
      paymentMethod,
      cashReceivedCents,
      changeCents,
      totalCents: lines.reduce((total, line) => total + line.unitPriceCents * line.qty, 0),
      lines,
    };

    const sold = new Map(lines.map((line) => [line.itemId as string, line.qty]));
    const updated = this.items().map((item) =>
      sold.has(item.id)
        ? { ...item, stock: Math.max(0, item.stock - (sold.get(item.id) ?? 0)) }
        : item,
    );
    this.items.set(updated);

    await this.db.putAll(
      'items',
      updated.filter((item) => sold.has(item.id)),
    );
    await this.db.put<SaleRecord>('sales', { ...sale, synced: false });
    await this.outbox.enqueue('SALE', sale);
    return sale;
  }

  // ---- inventory ----------------------------------------------------------

  async createItem(input: {
    categoryId: string;
    name: string;
    priceCents: number;
    stock: number;
  }): Promise<Item> {
    const item: Item = {
      id: crypto.randomUUID(),
      categoryId: input.categoryId,
      name: input.name,
      priceCents: input.priceCents,
      stock: input.stock,
      deleted: false,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    this.items.update((items) => [...items, item]);
    await this.db.put('items', item);
    await this.outbox.enqueue('ITEM_CREATE', {
      id: item.id,
      categoryId: item.categoryId,
      name: item.name,
      priceCents: item.priceCents,
      stock: item.stock,
    });
    return item;
  }

  async updateItem(
    id: string,
    input: { categoryId: string; name: string; priceCents: number; stock: number },
  ): Promise<void> {
    const current = this.items().find((item) => item.id === id);
    if (!current) return;
    await this.mutateItem({ ...current, ...input }, 'ITEM_UPDATE', {
      id,
      categoryId: input.categoryId,
      name: input.name,
      priceCents: input.priceCents,
      stock: input.stock,
      version: current.version,
    });
  }

  async setStock(id: string, stock: number): Promise<void> {
    const current = this.items().find((item) => item.id === id);
    if (!current) return;
    const clamped = Math.max(0, Math.round(stock));
    await this.mutateItem({ ...current, stock: clamped }, 'ITEM_STOCK', {
      id,
      stock: clamped,
      version: current.version,
    });
  }

  async deleteItem(id: string): Promise<void> {
    const current = this.items().find((item) => item.id === id);
    if (!current) return;
    this.cart.update((lines) => lines.filter((line) => line.itemId !== id));
    await this.mutateItem({ ...current, deleted: true }, 'ITEM_DELETE', {
      id,
      version: current.version,
    });
  }

  async createCategory(name: string): Promise<Category> {
    const category: Category = {
      id: crypto.randomUUID(),
      name,
      position: this.categories().length,
      deleted: false,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    this.categories.update((categories) => [...categories, category]);
    await this.db.put('categories', category);
    await this.outbox.enqueue('CATEGORY_CREATE', { id: category.id, name });
    return category;
  }

  async renameCategory(id: string, name: string): Promise<void> {
    const current = this.categories().find((category) => category.id === id);
    if (!current) return;
    await this.mutateCategory({ ...current, name }, 'CATEGORY_RENAME', {
      id,
      name,
      version: current.version,
    });
  }

  /** Retiring a category retires its articles too, as in the design. */
  async deleteCategory(id: string): Promise<void> {
    const current = this.categories().find((category) => category.id === id);
    if (!current) return;
    const retiredIds = new Set(
      this.items()
        .filter((item) => item.categoryId === id && !item.deleted)
        .map((item) => item.id),
    );
    const retired = this.items().map((item) =>
      retiredIds.has(item.id) ? { ...item, deleted: true, version: item.version + 1 } : item,
    );
    this.items.set(retired);
    this.cart.update((lines) => lines.filter((line) => !retiredIds.has(line.itemId)));
    await this.db.putAll(
      'items',
      retired.filter((item) => retiredIds.has(item.id)),
    );
    await this.mutateCategory({ ...current, deleted: true }, 'CATEGORY_DELETE', {
      id,
      version: current.version,
    });
  }

  // ---- helpers ------------------------------------------------------------

  private async mutateItem(next: Item, kind: OutboxKind, payload: unknown): Promise<void> {
    const bumped: Item = { ...next, version: next.version + 1, updatedAt: new Date().toISOString() };
    this.items.set(merge(this.items(), [bumped]));
    await this.db.put('items', bumped);
    await this.outbox.enqueue(kind, payload);
  }

  private async mutateCategory(next: Category, kind: OutboxKind, payload: unknown): Promise<void> {
    const bumped: Category = {
      ...next,
      version: next.version + 1,
      updatedAt: new Date().toISOString(),
    };
    this.categories.set(merge(this.categories(), [bumped]));
    await this.db.put('categories', bumped);
    await this.outbox.enqueue(kind, payload);
  }

  private dropCartLinesForMissingItems(): void {
    const sellable = new Set(this.liveItems().map((item) => item.id));
    this.cart.update((lines) => lines.filter((line) => sellable.has(line.itemId)));
  }

  private readStoredCart(): CartLine[] {
    try {
      const raw = this.prefs.cart;
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as CartLine[]) : [];
    } catch {
      return [];
    }
  }

  private async pruneOldSales(): Promise<void> {
    const cutoff = Date.now() - SALE_RETENTION_DAYS * 86_400_000;
    const sales = await this.db.getAll<SaleRecord>('sales');
    for (const sale of sales) {
      if (sale.synced && Date.parse(sale.soldAt) < cutoff) await this.db.delete('sales', sale.id);
    }
  }
}

function merge<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  const byId = new Map(current.map((entity) => [entity.id, entity]));
  incoming.forEach((entity) => byId.set(entity.id, entity));
  return [...byId.values()];
}

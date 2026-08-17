import { TestBed } from '@angular/core/testing';

import { KassaDb } from '../db/kassa-db';
import { Category, Item, OutboxEntry, Sale, SaleRecord } from '../models';
import { Outbox } from '../sync/outbox';
import { PosStore } from './pos-store';

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: overrides.id ?? crypto.randomUUID(),
    categoryId: overrides.categoryId ?? 'cat-1',
    name: overrides.name ?? 'Cola',
    priceCents: overrides.priceCents ?? 250,
    stock: overrides.stock ?? 10,
    deleted: overrides.deleted ?? false,
    version: overrides.version ?? 1,
    updatedAt: overrides.updatedAt ?? '2026-08-17T10:00:00Z',
  };
}

function category(overrides: Partial<Category> = {}): Category {
  return {
    id: overrides.id ?? 'cat-1',
    name: overrides.name ?? 'Dranken',
    position: overrides.position ?? 0,
    deleted: overrides.deleted ?? false,
    version: overrides.version ?? 1,
    updatedAt: overrides.updatedAt ?? '2026-08-17T10:00:00Z',
  };
}

describe('PosStore', () => {
  let store: PosStore;
  let outbox: Outbox;
  let db: KassaDb;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    // jsdom has no IndexedDB, so KassaDb falls back to memory -- which is
    // exactly the path this suite wants to exercise.
    db = TestBed.inject(KassaDb);
    outbox = TestBed.inject(Outbox);
    store = TestBed.inject(PosStore);
    await store.hydrate();
  });

  describe('cart', () => {
    beforeEach(() => {
      store.categories.set([category()]);
      store.items.set([item({ id: 'i1', name: 'Cola', priceCents: 250, stock: 10 })]);
    });

    it('adds a line and then increments it', () => {
      store.addToCart('i1');
      store.addToCart('i1');
      expect(store.cart()).toEqual([{ itemId: 'i1', qty: 2 }]);
      expect(store.cartCount()).toBe(2);
      expect(store.cartTotalCents()).toBe(500);
    });

    it('drops a line when its quantity reaches zero', () => {
      store.addToCart('i1');
      store.bump('i1', -1);
      expect(store.cart()).toEqual([]);
      expect(store.cartTotalCents()).toBe(0);
    });

    it('prices lines from the current item, not a stale copy', () => {
      store.addToCart('i1');
      store.items.set([item({ id: 'i1', priceCents: 300, stock: 10 })]);
      expect(store.cartTotalCents()).toBe(300);
    });
  });

  describe('completeSale', () => {
    beforeEach(() => {
      store.categories.set([category()]);
      store.items.set([item({ id: 'i1', name: 'Cola', priceCents: 250, stock: 10 })]);
      store.addToCart('i1');
      store.addToCart('i1');
    });

    it('lowers local stock straight away', async () => {
      await store.completeSale('CASH', 1000, 500);
      expect(store.items()[0].stock).toBe(8);
    });

    it('never lets stock go below zero', async () => {
      store.items.set([item({ id: 'i1', stock: 1 })]);
      await store.completeSale('CARD', null, 0);
      expect(store.items()[0].stock).toBe(0);
    });

    it('queues the sale for the server', async () => {
      const sale = await store.completeSale('CASH', 1000, 500);
      const entries = await outbox.all();
      expect(entries.length).toBe(1);
      expect(entries[0].kind).toBe('SALE');
      expect((entries[0].payload as Sale).id).toBe(sale.id);
      expect(outbox.pending()).toBe(1);
    });

    it('snapshots name and price onto the lines', async () => {
      const sale = await store.completeSale('CASH', 1000, 500);
      expect(sale.lines).toEqual([
        expect.objectContaining({ itemId: 'i1', itemName: 'Cola', unitPriceCents: 250, qty: 2 }),
      ]);
      expect(sale.totalCents).toBe(500);
    });

    it('keeps the sale on the device so history works offline', async () => {
      const sale = await store.completeSale('CARD', null, 0);
      const stored = await db.getAll<SaleRecord>('sales');
      expect(stored.map((record) => record.id)).toContain(sale.id);
      expect(stored[0].synced).toBe(false);
    });

    it('leaves the basket alone until the flow is closed', async () => {
      await store.completeSale('CARD', null, 0);
      expect(store.cartCount()).toBe(2);
    });
  });

  describe('inventory edits', () => {
    beforeEach(() => {
      store.categories.set([category()]);
      store.items.set([item({ id: 'i1', version: 1, stock: 10 })]);
    });

    it('queues the version it read and bumps the local one', async () => {
      await store.setStock('i1', 4);
      const [entry] = await outbox.all();
      expect(entry.kind).toBe('ITEM_STOCK');
      expect(entry.payload).toEqual({ id: 'i1', stock: 4, version: 1 });
      expect(store.items()[0].version).toBe(2);
    });

    it('chains offline edits so they replay in order on the server', async () => {
      await store.setStock('i1', 4);
      await store.setStock('i1', 6);
      const versions = (await outbox.all()).map(
        (entry: OutboxEntry) => (entry.payload as { version: number }).version,
      );
      expect(versions).toEqual([1, 2]);
    });

    it('refuses to store negative stock', async () => {
      await store.setStock('i1', -5);
      expect(store.items()[0].stock).toBe(0);
    });

    it('retires the articles of a deleted category', async () => {
      store.items.set([item({ id: 'i1', categoryId: 'cat-1' }), item({ id: 'i2', categoryId: 'cat-2' })]);
      await store.deleteCategory('cat-1');
      expect(store.items().find((entry) => entry.id === 'i1')?.deleted).toBe(true);
      expect(store.items().find((entry) => entry.id === 'i2')?.deleted).toBe(false);
      expect(store.liveItems().map((entry) => entry.id)).toEqual(['i2']);
    });

    it('takes a deleted item out of the basket', async () => {
      store.addToCart('i1');
      await store.deleteItem('i1');
      expect(store.cart()).toEqual([]);
    });
  });

  describe('server reconciliation', () => {
    it('adopts the server row over the local one', async () => {
      store.items.set([item({ id: 'i1', name: 'Cola', version: 1 })]);
      await store.adoptItem(item({ id: 'i1', name: 'Cola zero', version: 4 }));
      expect(store.items()[0].name).toBe('Cola zero');
      expect(store.items()[0].version).toBe(4);
    });

    it('applies a tombstone so a row deleted elsewhere disappears', async () => {
      store.items.set([item({ id: 'i1' })]);
      await store.applyCatalog([], [item({ id: 'i1', deleted: true, version: 2 })]);
      expect(store.liveItems()).toEqual([]);
    });

    it('sorts categories by position', async () => {
      await store.applyCatalog(
        [category({ id: 'b', name: 'IJs', position: 1 }), category({ id: 'a', name: 'Dranken', position: 0 })],
        [],
      );
      expect(store.liveCategories().map((entry) => entry.name)).toEqual(['Dranken', 'IJs']);
    });
  });
});

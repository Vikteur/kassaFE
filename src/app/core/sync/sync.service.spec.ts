import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { KassaApi } from '../api/kassa-api';
import { Preferences } from '../db/preferences';
import { Category, Item, SaleBatchResponse } from '../models';
import { PosStore } from '../store/pos-store';
import { Toast } from '../ui/toast';
import { Connectivity } from './connectivity';
import { Outbox } from './outbox';
import { SyncService } from './sync.service';

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: overrides.id ?? 'i1',
    categoryId: overrides.categoryId ?? 'cat-1',
    name: overrides.name ?? 'Cola',
    priceCents: overrides.priceCents ?? 250,
    stock: overrides.stock ?? 10,
    deleted: overrides.deleted ?? false,
    version: overrides.version ?? 1,
    updatedAt: overrides.updatedAt ?? '2026-08-17T10:00:00Z',
  };
}

function batchResponse(items: Item[], accepted: string[]): SaleBatchResponse {
  return { serverTime: '2026-08-17T12:00:00Z', accepted, created: accepted, items };
}

class ApiStub {
  pushSalesCalls: unknown[][] = [];
  pushSalesResult: SaleBatchResponse | Error = batchResponse([], []);
  setStockError: Error | null = null;
  setStockCalls: unknown[] = [];
  catalogResult = { serverTime: '2026-08-17T12:00:00Z', categories: [] as Category[], items: [] as Item[] };

  ping = () => Promise.resolve({});
  employees = () => Promise.resolve([]);
  catalog = () => Promise.resolve(this.catalogResult);

  pushSales = (sales: unknown[]) => {
    this.pushSalesCalls.push(sales);
    return this.pushSalesResult instanceof Error
      ? Promise.reject(this.pushSalesResult)
      : Promise.resolve(this.pushSalesResult);
  };

  setStock = (id: string, body: unknown) => {
    this.setStockCalls.push({ id, body });
    return this.setStockError ? Promise.reject(this.setStockError) : Promise.resolve(item());
  };

  createItem = () => Promise.resolve(item());
  updateItem = () => Promise.resolve(item());
  deleteItem = () => Promise.resolve(undefined);
  createCategory = () => Promise.resolve({} as Category);
  renameCategory = () => Promise.resolve({} as Category);
  deleteCategory = () => Promise.resolve(undefined);
  report = () => Promise.reject(new Error('not used'));
}

describe('SyncService', () => {
  let api: ApiStub;
  let sync: SyncService;
  let store: PosStore;
  let outbox: Outbox;
  let connectivity: Connectivity;
  let warnings: string[];

  beforeEach(async () => {
    localStorage.clear();
    api = new ApiStub();
    warnings = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: KassaApi, useValue: api },
        {
          provide: Toast,
          useValue: { show: (m: string) => warnings.push(m), warn: (m: string) => warnings.push(m) },
        },
      ],
    });
    store = TestBed.inject(PosStore);
    outbox = TestBed.inject(Outbox);
    sync = TestBed.inject(SyncService);
    connectivity = TestBed.inject(Connectivity);
    await store.hydrate();
    store.items.set([item({ id: 'i1', stock: 10 })]);
  });

  it('uploads a queued sale and clears it from the outbox', async () => {
    api.pushSalesResult = batchResponse([item({ id: 'i1', stock: 8, version: 2 })], []);
    store.addToCart('i1');
    const sale = await store.completeSale('CARD', null, 0);
    api.pushSalesResult = batchResponse([item({ id: 'i1', stock: 9, version: 2 })], [sale.id]);

    await sync.syncNow();

    expect(api.pushSalesCalls.length).toBe(1);
    expect(await outbox.all()).toEqual([]);
    expect(outbox.pending()).toBe(0);
  });

  it('adopts the stock the server reports back', async () => {
    store.addToCart('i1');
    const sale = await store.completeSale('CARD', null, 0);
    // Another till sold two of the same article while we were offline.
    api.pushSalesResult = batchResponse([item({ id: 'i1', stock: 6, version: 5 })], [sale.id]);

    await sync.syncNow();

    expect(store.items()[0].stock).toBe(6);
    expect(store.items()[0].version).toBe(5);
  });

  it('sends consecutive sales as one request', async () => {
    store.addToCart('i1');
    await store.completeSale('CARD', null, 0);
    store.addToCart('i1');
    await store.completeSale('CASH', 500, 250);

    await sync.syncNow();

    expect(api.pushSalesCalls.length).toBe(1);
    expect(api.pushSalesCalls[0].length).toBe(2);
  });

  it('keeps the queue intact when the network is down', async () => {
    store.addToCart('i1');
    await store.completeSale('CARD', null, 0);
    api.pushSalesResult = new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' });

    await sync.syncNow();

    expect((await outbox.all()).length).toBe(1);
    expect(connectivity.online()).toBe(false);
  });

  it('keeps the queue intact when the server errors', async () => {
    store.addToCart('i1');
    await store.completeSale('CARD', null, 0);
    api.pushSalesResult = new HttpErrorResponse({ status: 503 });

    await sync.syncNow();

    expect((await outbox.all()).length).toBe(1);
  });

  it('adopts the winning row on a version conflict and drops its own edit', async () => {
    await store.setStock('i1', 3);
    api.setStockError = new HttpErrorResponse({
      status: 409,
      error: { current: item({ id: 'i1', stock: 7, version: 9, name: 'Cola zero' }) },
    });

    await sync.syncNow();

    expect(await outbox.all()).toEqual([]);
    expect(store.items()[0].stock).toBe(7);
    expect(store.items()[0].name).toBe('Cola zero');
    expect(warnings.some((message) => message.includes('elders gewijzigd'))).toBe(true);
  });

  it('drops an entry the server will never accept so the queue cannot jam', async () => {
    await store.setStock('i1', 3);
    api.setStockError = new HttpErrorResponse({ status: 400 });

    await sync.syncNow();

    expect(await outbox.all()).toEqual([]);
    expect(warnings.length).toBeGreaterThan(0);
  });

  it('records the server time so the next pull is a delta', async () => {
    await sync.syncNow();
    expect(TestBed.inject(Preferences).lastSyncAt).toBe('2026-08-17T12:00:00Z');
  });

  it('collapses concurrent calls into one run', async () => {
    store.addToCart('i1');
    await store.completeSale('CARD', null, 0);

    await Promise.all([sync.syncNow(), sync.syncNow(), sync.syncNow()]);

    expect(api.pushSalesCalls.length).toBe(1);
  });
});

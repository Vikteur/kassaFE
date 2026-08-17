import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

import { KassaApi } from '../api/kassa-api';
import { Preferences } from '../db/preferences';
import { Category, Item, OutboxEntry, Sale } from '../models';
import { PosStore } from '../store/pos-store';
import { Toast } from '../ui/toast';
import { Connectivity } from './connectivity';
import { Outbox } from './outbox';

/** Thrown to stop draining the queue; the entries stay put and retry later. */
class SyncPaused extends Error {}

const POLL_INTERVAL_MS = 60_000;
const MAX_ATTEMPTS = 5;

/**
 * Drains the outbox, then pulls whatever changed on the server.
 *
 * Order matters. Pushing first means the delta pull cannot overwrite an edit
 * that has not been uploaded yet, and it guarantees an article exists on the
 * server before a sale referencing it arrives.
 *
 * There is no Background Sync registration: the ngsw service worker does not
 * surface the sync event, and the drain logic lives in the page anyway. A till
 * app is open while it is in use, so the online event, a tab becoming visible
 * and a one-minute poll cover it.
 */
@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly api = inject(KassaApi);
  private readonly outbox = inject(Outbox);
  private readonly store = inject(PosStore);
  private readonly prefs = inject(Preferences);
  private readonly connectivity = inject(Connectivity);
  private readonly toast = inject(Toast);

  private inFlight: Promise<void> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly syncing = signal(false);
  readonly lastSyncedAt = signal<string | null>(null);

  /** Wires the triggers. Safe to call once, from the app shell. */
  start(): void {
    if (typeof window === 'undefined' || this.timer !== null) return;
    window.addEventListener('online', () => void this.syncNow());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.syncNow();
    });
    this.timer = setInterval(() => void this.syncNow(), POLL_INTERVAL_MS);
  }

  /** Collapses concurrent calls so a poll and a reconnect cannot overlap. */
  syncNow(): Promise<void> {
    this.inFlight ??= this.run().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async run(): Promise<void> {
    this.syncing.set(true);
    try {
      await this.drain();
      await this.pull();
      this.connectivity.report(true);
      this.lastSyncedAt.set(new Date().toISOString());
    } catch (error) {
      if (!(error instanceof SyncPaused)) this.connectivity.report(false);
    } finally {
      this.syncing.set(false);
      await this.outbox.refresh();
    }
  }

  // ---- push ---------------------------------------------------------------

  private async drain(): Promise<void> {
    const entries = await this.outbox.all();
    let index = 0;
    while (index < entries.length) {
      if (entries[index].kind === 'SALE') {
        // Consecutive sales go up as one request; the run keeps FIFO intact.
        const run: OutboxEntry[] = [];
        while (index < entries.length && entries[index].kind === 'SALE') run.push(entries[index++]);
        await this.pushSales(run);
      } else {
        await this.pushMutation(entries[index]);
        index++;
      }
    }
  }

  private async pushSales(entries: OutboxEntry[]): Promise<void> {
    const sales = entries.map((entry) => entry.payload as Sale);
    try {
      const response = await this.api.pushSales(sales);
      // The server owns stock; adopt whatever it says the levels are now.
      await this.store.applyCatalog([], response.items);
      for (const id of response.accepted) await this.store.markSaleSynced(id);
      for (const entry of entries) await this.outbox.remove(entry.seq);
    } catch (error) {
      await this.onFailure(error, entries, 'Verkoop kon niet worden gesynchroniseerd');
    }
  }

  private async pushMutation(entry: OutboxEntry): Promise<void> {
    try {
      await this.dispatch(entry);
      await this.outbox.remove(entry.seq);
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 409) {
        await this.resolveConflict(entry, error);
        await this.outbox.remove(entry.seq);
        return;
      }
      await this.onFailure(error, [entry], 'Wijziging kon niet worden opgeslagen');
    }
  }

  private async dispatch(entry: OutboxEntry): Promise<void> {
    const payload = entry.payload as Record<string, never>;
    switch (entry.kind) {
      case 'CATEGORY_CREATE':
        await this.api.createCategory(payload as unknown as { id: string; name: string });
        return;
      case 'CATEGORY_RENAME': {
        const body = payload as unknown as { id: string; name: string; version: number };
        await this.api.renameCategory(body.id, { name: body.name, version: body.version });
        return;
      }
      case 'CATEGORY_DELETE': {
        const body = payload as unknown as { id: string; version: number };
        await this.api.deleteCategory(body.id, body.version);
        return;
      }
      case 'ITEM_CREATE':
        await this.api.createItem(
          payload as unknown as {
            id: string;
            categoryId: string;
            name: string;
            priceCents: number;
            stock: number;
          },
        );
        return;
      case 'ITEM_UPDATE': {
        const body = payload as unknown as {
          id: string;
          categoryId: string;
          name: string;
          priceCents: number;
          stock: number;
          version: number;
        };
        await this.api.updateItem(body.id, body);
        return;
      }
      case 'ITEM_STOCK': {
        const body = payload as unknown as { id: string; stock: number; version: number };
        await this.api.setStock(body.id, { stock: body.stock, version: body.version });
        return;
      }
      case 'ITEM_DELETE': {
        const body = payload as unknown as { id: string; version: number };
        await this.api.deleteItem(body.id, body.version);
        return;
      }
      case 'SALE':
        await this.api.pushSales([entry.payload as Sale]);
        return;
    }
  }

  /**
   * Another till won. Take its row, tell the cashier, and drop our edit rather
   * than silently overwriting work someone else just did.
   */
  private async resolveConflict(entry: OutboxEntry, error: HttpErrorResponse): Promise<void> {
    const current = (error.error as { current?: unknown } | null)?.current;
    if (!current) return;
    if (entry.kind.startsWith('CATEGORY')) {
      await this.store.adoptCategory(current as Category);
      this.toast.warn('Categorie was elders gewijzigd - de andere versie is behouden');
    } else {
      await this.store.adoptItem(current as Item);
      this.toast.warn('Artikel was elders gewijzigd - de andere versie is behouden');
    }
  }

  /**
   * Network and server errors pause the queue so nothing is lost. A rejection
   * the server will never accept is dropped instead, otherwise one bad entry
   * blocks every sale behind it forever.
   */
  private async onFailure(error: unknown, entries: OutboxEntry[], message: string): Promise<void> {
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    const retryable = status === 0 || status === 408 || status === 429 || status >= 500;

    if (retryable) {
      this.connectivity.report(false);
      throw new SyncPaused();
    }

    for (const entry of entries) {
      const attempts = entry.attempts + 1;
      if (attempts >= MAX_ATTEMPTS || (status >= 400 && status < 500)) {
        await this.outbox.remove(entry.seq);
      } else {
        await this.outbox.recordAttempt(entry, `${status}`);
      }
    }
    this.toast.warn(`${message} (${status || 'netwerkfout'})`);
  }

  // ---- pull ---------------------------------------------------------------

  private async pull(): Promise<void> {
    const since = this.prefs.lastSyncAt;
    const [catalog, employees] = await Promise.all([this.api.catalog(since), this.api.employees()]);
    await this.store.applyCatalog(catalog.categories, catalog.items);
    await this.store.applyEmployees(employees);
    this.prefs.lastSyncAt = catalog.serverTime;
  }
}

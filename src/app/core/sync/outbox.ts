import { Injectable, inject, signal } from '@angular/core';

import { KassaDb } from '../db/kassa-db';
import { OutboxEntry, OutboxKind } from '../models';

/**
 * Durable FIFO queue of writes that have not reached the server yet. Every
 * mutation lands here first, which is what lets the till keep selling with the
 * network unplugged.
 */
@Injectable({ providedIn: 'root' })
export class Outbox {
  private readonly db = inject(KassaDb);
  private readonly pending$ = signal(0);

  readonly pending = this.pending$.asReadonly();

  async refresh(): Promise<void> {
    this.pending$.set((await this.all()).length);
  }

  async enqueue(kind: OutboxKind, payload: unknown): Promise<void> {
    await this.db.put<OutboxEntry>('outbox', { kind, payload, createdAt: Date.now(), attempts: 0 });
    this.pending$.update((count) => count + 1);
  }

  /** Ordered by insertion: an item must reach the server before a sale cites it. */
  async all(): Promise<OutboxEntry[]> {
    const entries = await this.db.getAll<OutboxEntry>('outbox');
    return entries.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  }

  async remove(seq: number | undefined): Promise<void> {
    if (seq === undefined) return;
    await this.db.delete('outbox', seq);
    this.pending$.update((count) => Math.max(0, count - 1));
  }

  async recordAttempt(entry: OutboxEntry, error: string): Promise<void> {
    await this.db.put<OutboxEntry>('outbox', { ...entry, attempts: entry.attempts + 1, lastError: error });
  }
}

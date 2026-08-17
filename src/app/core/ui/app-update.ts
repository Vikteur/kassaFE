import { ApplicationRef, Injectable, effect, inject } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { concat, filter, first, interval } from 'rxjs';

import { PosStore } from '../store/pos-store';

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Picks up new builds.
 *
 * Without this a till keeps running whatever version it cached the first time
 * it was opened -- a service worker will happily serve a months-old app shell
 * forever. It checks on startup and every six hours, and swaps in the new
 * version the moment the basket is empty, never mid-order.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdate {
  private readonly updates = inject(SwUpdate);
  private readonly appRef = inject(ApplicationRef);
  private readonly store = inject(PosStore);

  private waiting = false;

  constructor() {
    // A basket emptying is the safe moment to reload.
    effect(() => {
      this.store.cartCount();
      this.applyIfIdle();
    });
  }

  start(): void {
    if (!this.updates.isEnabled) return;

    // Polling before the app is stable never settles, so wait for that first.
    const stable = this.appRef.isStable.pipe(first((isStable) => isStable));
    concat(stable, interval(CHECK_INTERVAL_MS)).subscribe(() => {
      void this.updates.checkForUpdate().catch(() => undefined);
    });

    this.updates.versionUpdates
      .pipe(filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'))
      .subscribe(() => {
        this.waiting = true;
        this.applyIfIdle();
      });
  }

  private applyIfIdle(): void {
    if (!this.waiting || this.store.cartCount() > 0) return;
    this.waiting = false;
    void this.updates.activateUpdate().then(() => document.location.reload());
  }
}

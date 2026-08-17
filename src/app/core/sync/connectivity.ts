import { DestroyRef, Injectable, inject, signal } from '@angular/core';

import { KassaApi } from '../api/kassa-api';

/**
 * `navigator.onLine` only reports whether a network interface exists -- it says
 * yes on a captive portal and on a LAN whose uplink is down. The authoritative
 * answer is whether a request to our own API actually came back, so the flag is
 * seeded from the browser and then corrected by real call outcomes.
 */
@Injectable({ providedIn: 'root' })
export class Connectivity {
  private readonly api = inject(KassaApi);
  private readonly online$ = signal(typeof navigator === 'undefined' || navigator.onLine);

  readonly online = this.online$.asReadonly();

  constructor() {
    if (typeof window === 'undefined') return;
    const goOnline = () => void this.probe();
    const goOffline = () => this.online$.set(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    });
  }

  /** Confirms the API is genuinely reachable. */
  async probe(): Promise<boolean> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.online$.set(false);
      return false;
    }
    try {
      await this.api.ping();
      this.online$.set(true);
      return true;
    } catch {
      this.online$.set(false);
      return false;
    }
  }

  /** Called by the sync loop so a successful or failed request updates the badge. */
  report(reachable: boolean): void {
    this.online$.set(reachable);
  }
}

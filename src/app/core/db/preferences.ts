import { Injectable } from '@angular/core';

const DEVICE_ID = 'kassa.deviceId';
const EMPLOYEE_ID = 'kassa.employeeId';
const LAST_SYNC = 'kassa.lastSyncAt';
const CART = 'kassa.cart';

/**
 * The handful of tiny, synchronous values that genuinely suit localStorage.
 * Everything with volume lives in IndexedDB instead.
 */
@Injectable({ providedIn: 'root' })
export class Preferences {
  /** Stable per install; every sale is tagged with it so tills stay tellable apart. */
  readonly deviceId = this.readOrCreateDeviceId();

  get employeeId(): string | null {
    return this.read(EMPLOYEE_ID);
  }

  set employeeId(value: string | null) {
    this.write(EMPLOYEE_ID, value);
  }

  /** Server time of the last successful catalogue pull; drives delta sync. */
  get lastSyncAt(): string | null {
    return this.read(LAST_SYNC);
  }

  set lastSyncAt(value: string | null) {
    this.write(LAST_SYNC, value);
  }

  /** A basket in progress survives a refresh or a crash mid-order. */
  get cart(): string | null {
    return this.read(CART);
  }

  set cart(value: string | null) {
    this.write(CART, value);
  }

  private readOrCreateDeviceId(): string {
    const existing = this.read(DEVICE_ID);
    if (existing) return existing;
    const created = crypto.randomUUID();
    this.write(DEVICE_ID, created);
    return created;
  }

  private read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private write(key: string, value: string | null): void {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // Storage disabled; the app still runs, it just forgets between sessions.
    }
  }
}

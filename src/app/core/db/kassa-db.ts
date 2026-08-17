import { Injectable } from '@angular/core';

export type StoreName = 'categories' | 'items' | 'employees' | 'sales' | 'outbox';

const DB_NAME = 'kassa-nova';
const DB_VERSION = 1;

/**
 * Minimal promise wrapper over IndexedDB.
 *
 * IndexedDB rather than localStorage: the catalogue plus a queue of unsent sales
 * outgrows the 5 MB string budget, and a synchronous write on the checkout path
 * would stall the register. Small preferences still live in localStorage.
 *
 * When IndexedDB is missing (private mode, a stripped-down webview, jsdom in the
 * tests) everything falls back to memory so the app keeps working for the session
 * instead of failing to boot.
 */
@Injectable({ providedIn: 'root' })
export class KassaDb {
  private connection: Promise<IDBDatabase | null> | null = null;
  private readonly memory = new Map<StoreName, Map<IDBValidKey, unknown>>();
  private memorySeq = 0;

  async getAll<T>(store: StoreName): Promise<T[]> {
    const db = await this.open();
    if (!db) return [...this.fallback(store).values()] as T[];
    return this.run(db, store, 'readonly', (objectStore) => objectStore.getAll()) as Promise<T[]>;
  }

  async put<T extends object>(store: StoreName, value: T): Promise<IDBValidKey> {
    const db = await this.open();
    if (!db) return this.memoryPut(store, value);
    return this.run(db, store, 'readwrite', (objectStore) => objectStore.put(value));
  }

  async putAll<T extends object>(store: StoreName, values: readonly T[]): Promise<void> {
    if (values.length === 0) return;
    const db = await this.open();
    if (!db) {
      values.forEach((value) => this.memoryPut(store, value));
      return;
    }
    await this.transaction(db, store, 'readwrite', (objectStore) => {
      values.forEach((value) => objectStore.put(value));
    });
  }

  async delete(store: StoreName, key: IDBValidKey): Promise<void> {
    const db = await this.open();
    if (!db) {
      this.fallback(store).delete(key);
      return;
    }
    await this.run(db, store, 'readwrite', (objectStore) => objectStore.delete(key));
  }

  async clear(store: StoreName): Promise<void> {
    const db = await this.open();
    if (!db) {
      this.fallback(store).clear();
      return;
    }
    await this.run(db, store, 'readwrite', (objectStore) => objectStore.clear());
  }

  private open(): Promise<IDBDatabase | null> {
    if (this.connection) return this.connection;
    this.connection = new Promise<IDBDatabase | null>((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      let request: IDBOpenDBRequest;
      try {
        request = indexedDB.open(DB_NAME, DB_VERSION);
      } catch {
        resolve(null);
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('categories')) {
          db.createObjectStore('categories', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('items')) {
          db.createObjectStore('items', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('employees')) {
          db.createObjectStore('employees', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('sales')) {
          db.createObjectStore('sales', { keyPath: 'id' }).createIndex('soldAt', 'soldAt');
        }
        if (!db.objectStoreNames.contains('outbox')) {
          // Auto-incrementing key doubles as the FIFO position of the queue.
          db.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    });
    return this.connection;
  }

  private run<T>(
    db: IDBDatabase,
    store: StoreName,
    mode: IDBTransactionMode,
    action: (objectStore: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const request = action(tx.objectStore(store));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  private transaction(
    db: IDBDatabase,
    store: StoreName,
    mode: IDBTransactionMode,
    action: (objectStore: IDBObjectStore) => void,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      action(tx.objectStore(store));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  private fallback(store: StoreName): Map<IDBValidKey, unknown> {
    let bucket = this.memory.get(store);
    if (!bucket) {
      bucket = new Map<IDBValidKey, unknown>();
      this.memory.set(store, bucket);
    }
    return bucket;
  }

  private memoryPut<T extends object>(store: StoreName, value: T): IDBValidKey {
    const record = value as Record<string, unknown>;
    if (store === 'outbox') {
      const seq = (record['seq'] as number) ?? ++this.memorySeq;
      record['seq'] = seq;
      this.fallback(store).set(seq, record);
      return seq;
    }
    const key = record['id'] as IDBValidKey;
    this.fallback(store).set(key, record);
    return key;
  }
}

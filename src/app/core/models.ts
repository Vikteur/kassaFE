/** Shapes exchanged with the API. Money is always integer cents. */

export interface Category {
  id: string;
  name: string;
  position: number;
  deleted: boolean;
  version: number;
  updatedAt: string;
}

export interface Item {
  id: string;
  categoryId: string;
  name: string;
  priceCents: number;
  stock: number;
  deleted: boolean;
  version: number;
  updatedAt: string;
}

/** Whoever is at the till. A sale is attributed to them and nothing more. */
export interface Employee {
  id: string;
  name: string;
}

export type PaymentMethod = 'CASH' | 'CARD';

export interface SaleLine {
  id: string;
  itemId: string | null;
  itemName: string;
  unitPriceCents: number;
  qty: number;
}

export interface Sale {
  id: string;
  employeeId: string | null;
  deviceId: string;
  /** ISO-8601 instant. */
  soldAt: string;
  paymentMethod: PaymentMethod;
  cashReceivedCents: number | null;
  changeCents: number | null;
  totalCents: number;
  lines: SaleLine[];
}

export interface CatalogResponse {
  serverTime: string;
  categories: Category[];
  items: Item[];
}

export interface SaleBatchResponse {
  serverTime: string;
  accepted: string[];
  created: string[];
  items: Item[];
}

export interface ReportRow {
  itemId: string | null;
  name: string;
  category: string;
  qty: number;
  revenueCents: number;
}

export interface ReportResponse {
  period: PeriodType;
  offset: number;
  from: string;
  toExclusive: string;
  rows: ReportRow[];
  stats: {
    revenueCents: number;
    vatCents: number;
    transactions: number;
    qty: number;
  };
}

export type PeriodType = 'DAY' | 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR';

/** A line in the on-screen basket. Quantity only; price is read from the item. */
export interface CartLine {
  itemId: string;
  qty: number;
}

export type OutboxKind =
  | 'SALE'
  | 'CATEGORY_CREATE'
  | 'CATEGORY_RENAME'
  | 'CATEGORY_DELETE'
  | 'ITEM_CREATE'
  | 'ITEM_UPDATE'
  | 'ITEM_STOCK'
  | 'ITEM_DELETE';

/**
 * One pending write. `seq` is assigned by IndexedDB and gives the queue its
 * order, which matters: an item has to exist on the server before a sale can
 * reference it.
 */
export interface OutboxEntry {
  seq?: number;
  kind: OutboxKind;
  payload: unknown;
  createdAt: number;
  attempts: number;
  lastError?: string;
}

/** A sale as held on this device, with whether the server has it yet. */
export interface SaleRecord extends Sale {
  synced: boolean;
}

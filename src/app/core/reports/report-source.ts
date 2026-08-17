import { Injectable, inject } from '@angular/core';

import { KassaApi } from '../api/kassa-api';
import { PeriodType, ReportResponse, ReportRow, SaleRecord } from '../models';
import { PosStore } from '../store/pos-store';
import { vatIncludedIn } from '../util/money';
import { periodRange } from '../util/periods';

export interface ReportResult {
  report: ReportResponse;
  /**
   * True when the numbers came from this device's own sales because the server
   * was unreachable. The screen says so rather than passing them off as the
   * shop's totals.
   */
  localOnly: boolean;
}

/**
 * Reporting reads from the server when it can, because only the server sees
 * every till. Offline it falls back to what this device recorded itself.
 */
@Injectable({ providedIn: 'root' })
export class ReportSource {
  private readonly api = inject(KassaApi);
  private readonly store = inject(PosStore);

  async load(period: PeriodType, offset: number): Promise<ReportResult> {
    try {
      return { report: await this.api.report(period, offset), localOnly: false };
    } catch {
      return { report: await this.fromLocalSales(period, offset), localOnly: true };
    }
  }

  private async fromLocalSales(period: PeriodType, offset: number): Promise<ReportResponse> {
    const { start, endExclusive } = periodRange(period, offset, new Date());
    const sales = (await this.store.localSales()).filter((sale) => {
      const at = Date.parse(sale.soldAt);
      return at >= start.getTime() && at < endExclusive.getTime();
    });

    const categoryOf = this.categoryLookup();
    const grouped = new Map<string, ReportRow>();
    let qty = 0;
    let revenueCents = 0;

    for (const sale of sales) {
      for (const line of sale.lines) {
        const key = `${line.itemId ?? ''}|${line.itemName}`;
        const row = grouped.get(key) ?? {
          itemId: line.itemId,
          name: line.itemName,
          category: categoryOf(line.itemId),
          qty: 0,
          revenueCents: 0,
        };
        row.qty += line.qty;
        row.revenueCents += line.qty * line.unitPriceCents;
        grouped.set(key, row);
        qty += line.qty;
        revenueCents += line.qty * line.unitPriceCents;
      }
    }

    return {
      period,
      offset: Math.max(0, offset),
      from: toIsoDate(start),
      toExclusive: toIsoDate(endExclusive),
      rows: [...grouped.values()].sort(
        (a, b) => b.revenueCents - a.revenueCents || a.name.localeCompare(b.name, 'nl'),
      ),
      stats: {
        revenueCents,
        vatCents: vatIncludedIn(revenueCents),
        transactions: countTransactions(sales),
        qty,
      },
    };
  }

  private categoryLookup(): (itemId: string | null) => string {
    const categories = new Map(this.store.categories().map((category) => [category.id, category.name]));
    const items = new Map(this.store.items().map((item) => [item.id, item.categoryId]));
    return (itemId) => {
      const categoryId = itemId ? items.get(itemId) : undefined;
      return (categoryId ? categories.get(categoryId) : undefined) ?? '-';
    };
  }
}

function countTransactions(sales: SaleRecord[]): number {
  return new Set(sales.map((sale) => sale.id)).size;
}

function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import {
  CatalogResponse,
  Category,
  Employee,
  Item,
  PeriodType,
  ReportResponse,
  Sale,
  SaleBatchResponse,
} from '../models';

const BASE = '/api/v1';

/**
 * Thin typed wrapper over the API. Every call may fail because the till is
 * offline; callers decide what that means rather than this layer swallowing it.
 */
@Injectable({ providedIn: 'root' })
export class KassaApi {
  private readonly http = inject(HttpClient);

  ping(): Promise<unknown> {
    return firstValueFrom(this.http.get(`${BASE}/ping`));
  }

  catalog(since: string | null): Promise<CatalogResponse> {
    const params = since ? new HttpParams().set('since', since) : undefined;
    return firstValueFrom(this.http.get<CatalogResponse>(`${BASE}/catalog`, { params }));
  }

  employees(): Promise<Employee[]> {
    return firstValueFrom(this.http.get<Employee[]>(`${BASE}/employees`));
  }

  pushSales(sales: Sale[]): Promise<SaleBatchResponse> {
    return firstValueFrom(this.http.post<SaleBatchResponse>(`${BASE}/sync/sales`, { sales }));
  }

  createCategory(body: { id: string; name: string }): Promise<Category> {
    return firstValueFrom(this.http.post<Category>(`${BASE}/categories`, body));
  }

  renameCategory(id: string, body: { name: string; version: number }): Promise<Category> {
    return firstValueFrom(this.http.put<Category>(`${BASE}/categories/${id}`, body));
  }

  deleteCategory(id: string, version: number): Promise<void> {
    const params = new HttpParams().set('version', version);
    return firstValueFrom(this.http.delete<void>(`${BASE}/categories/${id}`, { params }));
  }

  createItem(body: {
    id: string;
    categoryId: string;
    name: string;
    priceCents: number;
    stock: number;
  }): Promise<Item> {
    return firstValueFrom(this.http.post<Item>(`${BASE}/items`, body));
  }

  updateItem(
    id: string,
    body: { categoryId: string; name: string; priceCents: number; stock: number; version: number },
  ): Promise<Item> {
    return firstValueFrom(this.http.put<Item>(`${BASE}/items/${id}`, body));
  }

  setStock(id: string, body: { stock: number; version: number }): Promise<Item> {
    return firstValueFrom(this.http.patch<Item>(`${BASE}/items/${id}/stock`, body));
  }

  deleteItem(id: string, version: number): Promise<void> {
    const params = new HttpParams().set('version', version);
    return firstValueFrom(this.http.delete<void>(`${BASE}/items/${id}`, { params }));
  }

  report(period: PeriodType, offset: number): Promise<ReportResponse> {
    const params = new HttpParams().set('period', period).set('offset', offset);
    return firstValueFrom(this.http.get<ReportResponse>(`${BASE}/reports/sales`, { params }));
  }
}

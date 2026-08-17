import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Category, Item } from '../../core/models';
import { PosStore } from '../../core/store/pos-store';
import { SalePage } from './sale-page';

function item(id: string, name: string, categoryId: string, priceCents: number): Item {
  return {
    id,
    categoryId,
    name,
    priceCents,
    stock: 10,
    deleted: false,
    version: 1,
    updatedAt: '2026-08-17T10:00:00Z',
  };
}

function category(id: string, name: string, position: number): Category {
  return { id, name, position, deleted: false, version: 1, updatedAt: '2026-08-17T10:00:00Z' };
}

describe('SalePage', () => {
  let fixture: ComponentFixture<SalePage>;
  let store: PosStore;

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const tiles = () =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.tile'));
  const tabs = () =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.tab'));

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [SalePage],
      providers: [provideRouter([]), provideHttpClient()],
    });
    store = TestBed.inject(PosStore);
    await store.hydrate();
    store.categories.set([category('c1', 'Dranken', 0), category('c2', 'IJs', 1)]);
    store.items.set([
      item('i1', 'Cola', 'c1', 250),
      item('i2', 'Pils 25cl', 'c1', 300),
      item('i3', 'Waterijs', 'c2', 120),
    ]);
    fixture = TestBed.createComponent(SalePage);
    await fixture.whenStable();
  });

  it('shows a tile per article with its price', async () => {
    expect(tiles().length).toBe(3);
    expect(text()).toContain('Cola');
    expect(text()).toContain('€ 2,50');
    expect(text()).toContain('€ 1,20');
  });

  it('offers an Alles tab plus one per category, each with a count', () => {
    expect(tabs().map((tab) => tab.textContent?.trim())).toEqual(['Alles3', 'Dranken2', 'IJs1']);
  });

  it('filters the grid when a category is chosen', async () => {
    tabs()[2].click();
    await fixture.whenStable();
    expect(tiles().length).toBe(1);
    expect(text()).toContain('Waterijs');
    expect(text()).not.toContain('Cola');
  });

  it('adds to the basket when a tile is tapped and badges the quantity', async () => {
    tiles()[0].click();
    tiles()[0].click();
    await fixture.whenStable();

    expect(store.cartCount()).toBe(2);
    expect(tiles()[0].querySelector('.tile__badge')?.textContent?.trim()).toBe('2');
  });

  it('shows an empty state instead of a blank grid', async () => {
    store.items.set([]);
    await fixture.whenStable();
    expect(text()).toContain('Geen artikelen in deze categorie');
  });
});

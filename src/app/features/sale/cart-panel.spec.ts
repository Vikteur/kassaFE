import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Item } from '../../core/models';
import { PosStore } from '../../core/store/pos-store';
import { CartPanel } from './cart-panel';

function item(id: string, name: string, priceCents: number): Item {
  return {
    id,
    categoryId: 'c1',
    name,
    priceCents,
    stock: 10,
    deleted: false,
    version: 1,
    updatedAt: '2026-08-17T10:00:00Z',
  };
}

describe('CartPanel', () => {
  let fixture: ComponentFixture<CartPanel>;
  let store: PosStore;

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const query = <T extends HTMLElement>(selector: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(selector);

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [CartPanel],
      providers: [provideHttpClient()],
    });
    store = TestBed.inject(PosStore);
    await store.hydrate();
    store.items.set([item('i1', 'Cola', 250), item('i2', 'Waterijs', 120)]);
    fixture = TestBed.createComponent(CartPanel);
    await fixture.whenStable();
  });

  it('invites the cashier to start when the basket is empty', () => {
    expect(text()).toContain('Tik op een artikel om het toe te voegen');
    expect(query<HTMLButtonElement>('.checkout')?.disabled).toBe(true);
  });

  it('totals the basket and breaks out the VAT already in the price', async () => {
    store.addToCart('i1');
    store.addToCart('i1');
    store.addToCart('i2');
    await fixture.whenStable();

    // 2 x 2,50 + 1,20 = 6,20 incl. 21% -> 1,08 VAT
    expect(text()).toContain('€ 6,20');
    expect(text()).toContain('€ 1,08');
    expect(text()).toContain('3 artikel(en)');
    expect(query<HTMLButtonElement>('.checkout')?.disabled).toBe(false);
  });

  it('drops a line when its quantity is stepped down to zero', async () => {
    store.addToCart('i1');
    await fixture.whenStable();

    query<HTMLButtonElement>('.stepper button')?.click();
    await fixture.whenStable();

    expect(store.cart()).toEqual([]);
    expect(text()).toContain('Tik op een artikel om het toe te voegen');
  });

  it('empties the basket on demand', async () => {
    store.addToCart('i1');
    await fixture.whenStable();

    query<HTMLButtonElement>('.link')?.click();
    await fixture.whenStable();

    expect(store.cartCount()).toBe(0);
  });
});

import { centsToInput, eur, parseAmountToCents, vatIncludedIn } from './money';

describe('money', () => {
  it('formats cents the Dutch way', () => {
    expect(eur(250)).toBe('€ 2,50');
    expect(eur(0)).toBe('€ 0,00');
    expect(eur(5)).toBe('€ 0,05');
  });

  it('groups thousands so a month of revenue stays readable', () => {
    expect(eur(1234567)).toBe('€ 12.345,67');
  });

  it('accepts a comma or a dot when the cashier types an amount', () => {
    expect(parseAmountToCents('12,50')).toBe(1250);
    expect(parseAmountToCents('12.50')).toBe(1250);
    expect(parseAmountToCents('€ 12,50')).toBe(1250);
  });

  it('treats unparseable input as zero rather than NaN', () => {
    expect(parseAmountToCents('')).toBe(0);
    expect(parseAmountToCents('abc')).toBe(0);
  });

  it('rounds to whole cents instead of carrying float dust', () => {
    expect(parseAmountToCents('0.145')).toBe(15);
    expect(parseAmountToCents('19.99')).toBe(1999);
  });

  it('round-trips a price through the edit field', () => {
    expect(parseAmountToCents(centsToInput(1999))).toBe(1999);
  });

  it('extracts VAT already contained in the price', () => {
    // 10,00 incl. 21% -> 10,00 - 10,00/1,21 = 1,74
    expect(vatIncludedIn(1000)).toBe(174);
    expect(vatIncludedIn(0)).toBe(0);
  });
});

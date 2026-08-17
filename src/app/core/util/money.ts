const FORMATTER = new Intl.NumberFormat('nl-BE', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 250 -> "€ 2,50". Grouping and comma decimals follow nl-BE. */
export function eur(cents: number): string {
  return FORMATTER.format(cents / 100).replace(' ', ' ');
}

/**
 * "12,50" or "12.50" -> 1250.
 *
 * The digits are read directly instead of going through a float: 0.145 is
 * 14.499999999999998 in binary, so `Math.round(value * 100)` quietly loses a
 * cent. Anything unparseable is 0, which is the safe answer at a till.
 */
export function parseAmountToCents(input: string): number {
  const cleaned = String(input ?? '')
    .replace(/[^0-9,.-]/g, '')
    .replace(',', '.');
  if (!/\d/.test(cleaned)) return 0;

  const negative = cleaned.startsWith('-');
  const [whole = '', fraction = ''] = cleaned.replace(/-/g, '').split('.');
  const euros = Number.parseInt(whole || '0', 10) || 0;

  // Keep three decimals so the third can round the second, half up.
  const digits = `${fraction}000`.slice(0, 3);
  let cents = Number.parseInt(digits.slice(0, 2), 10) || 0;
  if (Number.parseInt(digits.charAt(2), 10) >= 5) cents += 1;

  const total = euros * 100 + cents;
  return negative ? -total : total;
}

/** 250 -> "2,50" for editing in a price field. */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

/**
 * Shelf prices already include VAT, so this pulls it back out instead of
 * adding it. Mirrors the server's rounding exactly.
 */
export function vatIncludedIn(grossCents: number, ratePermille = 210): number {
  return Math.round((grossCents * ratePermille) / (1000 + ratePermille));
}

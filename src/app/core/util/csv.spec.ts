import { ReportResponse } from '../models';
import { reportFilename, reportToCsv } from './csv';

function report(rows: ReportResponse['rows']): ReportResponse {
  const qty = rows.reduce((total, row) => total + row.qty, 0);
  const revenueCents = rows.reduce((total, row) => total + row.revenueCents, 0);
  return {
    period: 'DAY',
    offset: 0,
    from: '2026-08-17',
    toExclusive: '2026-08-18',
    rows,
    stats: { revenueCents, vatCents: 0, transactions: rows.length, qty },
  };
}

describe('reportToCsv', () => {
  it('writes the header Excel expects in a Dutch locale', () => {
    const csv = reportToCsv(report([]));
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(csv).toContain('Artikel;Categorie;Aantal;Omzet (EUR)');
  });

  it('uses comma decimals and semicolon separators', () => {
    const csv = reportToCsv(
      report([{ itemId: 'a', name: 'Cola', category: 'Dranken', qty: 12, revenueCents: 3000 }]),
    );
    expect(csv).toContain('Cola;Dranken;12;30,00');
  });

  it('pads cents below one euro', () => {
    const csv = reportToCsv(
      report([{ itemId: 'a', name: 'Snoep', category: 'IJs', qty: 1, revenueCents: 5 }]),
    );
    expect(csv).toContain('Snoep;IJs;1;0,05');
  });

  it('quotes a name that would otherwise break the separator', () => {
    const csv = reportToCsv(
      report([{ itemId: 'a', name: 'Cola; groot', category: 'Dranken', qty: 1, revenueCents: 250 }]),
    );
    expect(csv).toContain('"Cola; groot";Dranken;1;2,50');
  });

  it('ends with a totals row', () => {
    const csv = reportToCsv(
      report([
        { itemId: 'a', name: 'Cola', category: 'Dranken', qty: 12, revenueCents: 3000 },
        { itemId: 'b', name: 'Waterijs', category: 'IJs', qty: 5, revenueCents: 600 },
      ]),
    );
    expect(csv.trimEnd().split('\n').pop()).toBe('Totaal;;17;36,00');
  });

  it('names the file after the period it covers', () => {
    expect(reportFilename('MONTH', '2026-08-01')).toBe('verkoop-month-2026-08-01.csv');
  });
});

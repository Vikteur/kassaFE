import { PeriodType, ReportResponse } from '../models';

const BOM = '﻿';

/**
 * Semicolon separated with comma decimals and a byte-order mark: what Excel in a
 * Dutch locale opens without an import wizard. Byte-identical to the server's
 * export, so an offline download is not a lesser file.
 */
export function reportToCsv(report: ReportResponse): string {
  const lines = ['Artikel;Categorie;Aantal;Omzet (EUR)'];
  for (const row of report.rows) {
    lines.push(
      [escape(row.name), escape(row.category), row.qty, amount(row.revenueCents)].join(';'),
    );
  }
  lines.push(`Totaal;;${report.stats.qty};${amount(report.stats.revenueCents)}`);
  return BOM + lines.join('\n') + '\n';
}

export function reportFilename(period: PeriodType, from: string): string {
  return `verkoop-${period.toLowerCase()}-${from}.csv`;
}

/** Hands the file to the browser. Works offline; nothing round-trips. */
export function downloadCsv(filename: string, contents: string): void {
  const blob = new Blob([contents], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function amount(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  return `${sign}${Math.floor(absolute / 100)},${String(absolute % 100).padStart(2, '0')}`;
}

function escape(value: string): string {
  const cleaned = (value ?? '').replace(/"/g, '""');
  return /[;\n"]/.test(cleaned) ? `"${cleaned}"` : cleaned;
}

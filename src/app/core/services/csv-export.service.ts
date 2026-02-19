import { Injectable } from '@angular/core';

export interface CsvColumn {
  header: string;
  key: string;
}

/**
 * Generic CSV export utility.
 * Converts an array of objects into a CSV file and triggers download.
 */
@Injectable({ providedIn: 'root' })
export class CsvExportService {
  /**
   * Export data as a CSV file download.
   *
   * @param filename - Name of the downloaded file (without extension)
   * @param columns - Column definitions (header label + key to extract from each row)
   * @param rows - Array of data objects
   */
  exportCsv(
    filename: string,
    columns: CsvColumn[],
    rows: Record<string, unknown>[],
  ): void {
    const csvContent = this.buildCsv(columns, rows);
    this.downloadCsv(filename, csvContent);
  }

  /**
   * Build a CSV string from columns + rows.
   */
  private buildCsv(columns: CsvColumn[], rows: Record<string, unknown>[]): string {
    const lines: string[] = [];

    // Header row
    lines.push(columns.map(c => this.escapeField(c.header)).join(','));

    // Data rows
    for (const row of rows) {
      const fields = columns.map(c => {
        const val = row[c.key];
        if (val == null) return '';
        return this.escapeField(String(val));
      });
      lines.push(fields.join(','));
    }

    return lines.join('\r\n');
  }

  /**
   * Escape a CSV field value.
   * Wraps in quotes if it contains commas, quotes, or newlines.
   */
  private escapeField(value: string): string {
    if (value.includes(',') || value.includes('"') || value.includes('\n') || value.includes('\r')) {
      return '"' + value.replace(/"/g, '""') + '"';
    }
    return value;
  }

  /**
   * Trigger a CSV file download in the browser.
   */
  private downloadCsv(filename: string, csvContent: string): void {
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}.csv`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();

    // Cleanup
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);
  }
}

/**
 * Neutralizes spreadsheet formula injection (CSV / Excel) by prefixing cells
 * beginning with =, +, -, @, tab, or carriage return with a single apostrophe.
 */
export function sanitizeSpreadsheetCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (str.length === 0) return "";
  const first = str[0];
  if (first === "=" || first === "+" || first === "-" || first === "@" || first === "\t" || first === "\r") {
    return `'${str}`;
  }
  return str;
}

/**
 * Escapes a single cell value for RFC-4180 CSV output with formula-injection protection.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

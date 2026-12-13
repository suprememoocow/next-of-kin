import type { FieldDef } from '../shared/fields';

const FORMULA_LEADERS = /^[=+\-@\t\r]/;

/**
 * Converts a validated value into something safe to write to a Google Sheets cell.
 *
 * - A value that a spreadsheet could treat as a formula (starts with = + - @, a tab
 *   or CR) gets a visible leading apostrophe. It then stays inert even if the sheet
 *   is exported to CSV and opened in Excel. Phone numbers are exempt because
 *   validation has already restricted them to digits, spaces and a leading +.
 * - Every non-empty value then gets Sheets' quote prefix ('), which forces the
 *   cell to plain text. That stops 0821234567 losing its leading zero and stops
 *   dates or numbers being reinterpreted. Sheets hides this prefix when displaying
 *   the cell.
 */
export function toSheetCell(value: string, field?: Pick<FieldDef, 'type'>): string {
  if (value === '') return '';
  let safe = value;
  if (FORMULA_LEADERS.test(safe) && field?.type !== 'tel') {
    safe = `'${safe}`;
  }
  return `'${safe}`;
}

/** Reverses the visible escaping, for comparing values read back from the sheet. */
export function fromSheetCell(value: unknown): string {
  const s = value == null ? '' : String(value);
  return s.startsWith("'") ? s.slice(1) : s;
}

const SAFE_TOKEN = /^[A-Za-z0-9._-]+$/;

/** Validates opaque identifiers sent by the client (submission IDs, version strings). */
export function safeToken(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  if (value.length === 0 || value.length > maxLength) return null;
  return SAFE_TOKEN.test(value) ? value : null;
}

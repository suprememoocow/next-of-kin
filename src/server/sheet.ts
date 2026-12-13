import { type FieldOptions, sheetHeaders } from '../shared/fields';
import { fromSheetCell } from './sanitize';

export const SUBMISSIONS = 'Submissions';
export const CURRENT = 'Current';
export const LOOKUP = 'Lookup';

const EMAIL_HEADER = 'Email';
const NAME_HEADER = 'Full name';
const MOBILE_HEADER = 'Mobile';
const TIMESTAMP_HEADER = 'Timestamp';

/** 1 -> A, 27 -> AA */
export function columnLetter(n: number): string {
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/**
 * Merges the headers already in the sheet with the headers the current
 * configuration needs. Existing columns are never removed or reordered, so old
 * data stays where it is. New headers are appended on the right.
 */
export function mergeHeaders(existing: readonly string[], wanted: readonly string[]): string[] {
  const result = existing.filter((h) => h !== '');
  for (const h of wanted) if (!result.includes(h)) result.push(h);
  return result;
}

/** Formula for the Current tab: latest submission per email, sorted by name. */
export function currentFormula(headers: readonly string[]): string {
  const last = columnLetter(headers.length);
  const ts = headers.indexOf(TIMESTAMP_HEADER) + 1;
  const email = headers.indexOf(EMAIL_HEADER) + 1;
  const name = headers.indexOf(NAME_HEADER) + 1;
  const data = `FILTER(${SUBMISSIONS}!A2:${last}, ${SUBMISSIONS}!${columnLetter(email)}2:${columnLetter(email)}<>"")`;
  // SORTN with ties mode 2 keeps the first row for each email; sorting newest
  // first beforehand makes that the latest submission.
  return `=IFERROR(SORT(SORTN(SORT(${data}, ${ts}, FALSE), 9^9, 2, ${email}, TRUE), ${name}, TRUE), "")`;
}

/** Formula for the Lookup tab: rows from Current whose name, email or mobile contains B1. */
export function lookupFormula(headers: readonly string[]): string {
  const last = columnLetter(headers.length);
  const col = (h: string) => {
    const c = columnLetter(headers.indexOf(h) + 1);
    return `${CURRENT}!${c}2:${c}`;
  };
  const haystack = `${col(NAME_HEADER)}&" "&${col(EMAIL_HEADER)}&" "&${col(MOBILE_HEADER)}`;
  return (
    `=IF(LEN(TRIM(B1))=0, "Type part of a name, email or phone number in B1", ` +
    `IFERROR(FILTER(${CURRENT}!A2:${last}, ISNUMBER(SEARCH(TRIM(B1), ${haystack}))), "No match"))`
  );
}

function getOrCreate(ss: GoogleAppsScript.Spreadsheet.Spreadsheet, name: string, index: number) {
  return ss.getSheetByName(name) ?? ss.insertSheet(name, index);
}

function readHeaders(sheet: GoogleAppsScript.Spreadsheet.Sheet): string[] {
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return [];
  return sheet
    .getRange(1, 1, 1, lastCol)
    .getValues()[0]!
    .map((v) => String(v).trim());
}

/**
 * Creates or updates the three tabs. Safe to run repeatedly: it only adds
 * missing columns and rewrites the Current and Lookup formulas.
 */
export function ensureSheets(options: FieldOptions): string[] {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const submissions = getOrCreate(ss, SUBMISSIONS, 0);
  const headers = mergeHeaders(readHeaders(submissions), sheetHeaders(options));
  if (submissions.getMaxColumns() < headers.length) {
    submissions.insertColumnsAfter(submissions.getMaxColumns(), headers.length - submissions.getMaxColumns());
  }
  submissions.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  submissions.setFrozenRows(1);
  submissions.getRange(2, 1, submissions.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd hh:mm');

  // Warn anyone editing the raw log by hand; use the menu actions instead.
  if (submissions.getProtections(SpreadsheetApp.ProtectionType.SHEET).length === 0) {
    submissions
      .protect()
      .setDescription('Submissions are added automatically. Use the Next of Kin menu to delete entries.')
      .setWarningOnly(true);
  }

  const current = getOrCreate(ss, CURRENT, 1);
  current.clear();
  current.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  current.getRange(2, 1).setFormula(currentFormula(headers));
  current.getRange(2, 1, current.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd hh:mm');
  current.setFrozenRows(1);

  const lookup = getOrCreate(ss, LOOKUP, 2);
  const search = String(lookup.getRange('B1').getValue() ?? '');
  lookup.clear();
  lookup.getRange('A1').setValue('Search:').setFontWeight('bold');
  lookup.getRange('B1').setValue(search).setBackground('#fff8c5');
  lookup.getRange(3, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  lookup.getRange(4, 1).setFormula(lookupFormula(headers));
  lookup.getRange(4, 1, lookup.getMaxRows() - 3, 1).setNumberFormat('yyyy-mm-dd hh:mm');
  lookup.setFrozenRows(3);

  return headers;
}

/** Appends one record, mapping values onto columns by header name. */
export function appendRecord(record: Record<string, string | Date | number>, options: FieldOptions): void {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SUBMISSIONS);
  let headers = sheet ? readHeaders(sheet) : [];
  if (!sheet || Object.keys(record).some((h) => !headers.includes(h))) {
    headers = ensureSheets(options);
    sheet = ss.getSheetByName(SUBMISSIONS)!;
  }
  const row = headers.map((h) => record[h] ?? '');
  sheet.appendRow(row);
}

interface Row {
  index: number; // 1-based sheet row
  email: string;
  timestamp: number;
  values: unknown[];
}

function readRows(): { sheet: GoogleAppsScript.Spreadsheet.Sheet; headers: string[]; rows: Row[] } {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SUBMISSIONS);
  if (!sheet) throw new Error(`The "${SUBMISSIONS}" sheet is missing. Run "Next of Kin > Set up sheets" first.`);
  const headers = readHeaders(sheet);
  const emailCol = headers.indexOf(EMAIL_HEADER);
  const tsCol = headers.indexOf(TIMESTAMP_HEADER);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { sheet, headers, rows: [] };
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  const rows = values.map((v, i) => {
    const ts = v[tsCol];
    return {
      index: i + 2,
      email: fromSheetCell(v[emailCol]).trim().toLowerCase(),
      timestamp: ts instanceof Date ? ts.getTime() : 0,
      values: v,
    };
  });
  return { sheet, headers, rows };
}

/** Rows that are not the latest submission for their email address. */
export function supersededRowIndexes(rows: readonly Pick<Row, 'index' | 'email' | 'timestamp'>[]): number[] {
  const latest = new Map<string, Pick<Row, 'index' | 'timestamp'>>();
  for (const r of rows) {
    if (!r.email) continue;
    const best = latest.get(r.email);
    if (!best || r.timestamp > best.timestamp || (r.timestamp === best.timestamp && r.index > best.index)) {
      latest.set(r.email, r);
    }
  }
  return rows.filter((r) => r.email && latest.get(r.email)!.index !== r.index).map((r) => r.index);
}

/** Deletes rows, bottom-up so indexes stay valid, grouping adjacent rows. */
function deleteRows(sheet: GoogleAppsScript.Spreadsheet.Sheet, indexes: number[]): void {
  const sorted = [...indexes].sort((a, b) => b - a);
  let i = 0;
  while (i < sorted.length) {
    const end = sorted[i]!;
    let start = end;
    while (i + 1 < sorted.length && sorted[i + 1] === start - 1) {
      start -= 1;
      i += 1;
    }
    sheet.deleteRows(start, end - start + 1);
    i += 1;
  }
}

export function removeSupersededRows(): number {
  const { sheet, rows } = readRows();
  const indexes = supersededRowIndexes(rows);
  deleteRows(sheet, indexes);
  return indexes.length;
}

export function findMemberRows(email: string): { headers: string[]; rows: Row[]; sheet: GoogleAppsScript.Spreadsheet.Sheet } {
  const key = email.trim().toLowerCase();
  const { sheet, headers, rows } = readRows();
  return { sheet, headers, rows: rows.filter((r) => r.email === key) };
}

export function deleteMemberRows(email: string): number {
  const { sheet, rows } = findMemberRows(email);
  deleteRows(sheet, rows.map((r) => r.index));
  return rows.length;
}

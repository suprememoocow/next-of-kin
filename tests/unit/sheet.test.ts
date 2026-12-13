import { beforeEach, describe, expect, it } from 'vitest';
import { parseHostnames } from '../../src/server/main';
import {
  CURRENT,
  LOOKUP,
  SUBMISSIONS,
  appendRecord,
  columnLetter,
  currentFormula,
  deleteMemberRows,
  ensureSheets,
  lookupFormula,
  mergeHeaders,
  removeSupersededRows,
  supersededRowIndexes,
} from '../../src/server/sheet';
import { sheetHeaders } from '../../src/shared/fields';
import { installFakeSpreadsheet, type FakeSpreadsheet } from './fake-sheets';

describe('columnLetter', () => {
  it.each([
    [1, 'A'],
    [26, 'Z'],
    [27, 'AA'],
    [52, 'AZ'],
    [703, 'AAA'],
  ])('%i -> %s', (n, letter) => expect(columnLetter(n)).toBe(letter));
});

describe('mergeHeaders', () => {
  it('keeps existing order and appends new headers', () => {
    expect(mergeHeaders(['A', 'B', ''], ['B', 'C', 'A', 'D'])).toEqual(['A', 'B', 'C', 'D']);
  });
});

describe('formulas', () => {
  const headers = sheetHeaders();
  it('builds the Current formula from header positions', () => {
    const f = currentFormula(headers);
    const last = columnLetter(headers.length);
    expect(f).toContain(`Submissions!A2:${last}`);
    // Timestamp is column 1, Email column 4, Full name column 3.
    expect(f).toContain('SORT(FILTER(Submissions!A2:');
    expect(f).toMatch(/, 1, FALSE\), 9\^9, 2, 4, TRUE\), 3, TRUE\)/);
  });
  it('builds a case-insensitive Lookup formula', () => {
    const f = lookupFormula(headers);
    expect(f).toContain('SEARCH(TRIM(B1), Current!C2:C&" "&Current!D2:D&" "&Current!E2:E)');
  });
});

describe('supersededRowIndexes', () => {
  it('keeps the latest row per email', () => {
    const rows = [
      { index: 2, email: 'a@x.com', timestamp: 100 },
      { index: 3, email: 'b@x.com', timestamp: 150 },
      { index: 4, email: 'a@x.com', timestamp: 300 },
      { index: 5, email: 'a@x.com', timestamp: 200 },
      { index: 6, email: '', timestamp: 50 },
    ];
    expect(supersededRowIndexes(rows).sort()).toEqual([2, 5]);
  });
});

describe('parseHostnames', () => {
  it('normalises a comma-separated list', () => {
    expect(parseHostnames(' MyClub.co.za, https://www.myclub.co.za/join ,\nother.org ')).toEqual([
      'myclub.co.za',
      'www.myclub.co.za',
      'other.org',
    ]);
    expect(parseHostnames('')).toEqual([]);
  });
});

describe('sheet operations', () => {
  let ss: FakeSpreadsheet;
  beforeEach(() => {
    ss = installFakeSpreadsheet();
  });

  it('creates the three tabs without a member number column by default', () => {
    ensureSheets({ memberNumber: 'off' });
    expect(ss.sheets.map((s) => s.name)).toEqual([SUBMISSIONS, CURRENT, LOOKUP]);
    const headers = ss.getSheetByName(SUBMISSIONS)!.headers();
    expect(headers).toEqual(sheetHeaders({ memberNumber: 'off' }));
    expect(headers).not.toContain('Member number');
    expect(ss.getSheetByName(CURRENT)!.formulas.get('2,1')).toMatch(/^=IFERROR\(SORT\(SORTN/);
    expect(ss.getSheetByName(LOOKUP)!.formulas.get('4,1')).toMatch(/SEARCH/);
  });

  it('adds the member number column on the right when turned on later', () => {
    ensureSheets({ memberNumber: 'off' });
    const before = ss.getSheetByName(SUBMISSIONS)!.headers();
    ensureSheets({ memberNumber: 'optional' });
    const after = ss.getSheetByName(SUBMISSIONS)!.headers();
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.at(-1)).toBe('Member number');
  });

  it('keeps the Lookup search term when re-run', () => {
    ensureSheets({ memberNumber: 'off' });
    ss.getSheetByName(LOOKUP)!.getRange('B1').setValue('thandi');
    ensureSheets({ memberNumber: 'off' });
    expect(ss.getSheetByName(LOOKUP)!.getRange('B1').getValue()).toBe('thandi');
  });

  it('appends records by header name and creates sheets if needed', () => {
    appendRecord({ Timestamp: 1, Email: "'a@x.com", 'Full name': "'A" }, { memberNumber: 'off' });
    const sheet = ss.getSheetByName(SUBMISSIONS)!;
    const headers = sheet.headers();
    const row = sheet.rows[1]!;
    expect(row[headers.indexOf('Email')]).toBe("'a@x.com");
    expect(row[headers.indexOf('Full name')]).toBe("'A");
    expect(row[headers.indexOf('Mobile')]).toBe('');
  });

  it('removes superseded rows and deletes members', () => {
    const opts = { memberNumber: 'off' } as const;
    ensureSheets(opts);
    const add = (email: string, t: number) => appendRecord({ Timestamp: new Date(t), Email: `'${email}` }, opts);
    add('a@x.com', 1);
    add('b@x.com', 2);
    add('A@x.com', 3);
    add('a@x.com', 4);
    add('c@x.com', 5);
    const sheet = ss.getSheetByName(SUBMISSIONS)!;
    const emailCol = sheet.headers().indexOf('Email');
    const emails = () => sheet.rows.slice(1).map((r) => r[emailCol]);

    expect(removeSupersededRows()).toBe(2);
    expect(emails()).toEqual(["'b@x.com", "'a@x.com", "'c@x.com"]);

    expect(deleteMemberRows(' B@X.com ')).toBe(1);
    expect(emails()).toEqual(["'a@x.com", "'c@x.com"]);
  });
});

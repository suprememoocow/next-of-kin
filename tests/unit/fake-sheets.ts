/**
 * A tiny in-memory stand-in for the parts of SpreadsheetApp that src/server/sheet.ts
 * uses. Just enough to test header handling, appends and deletes.
 */

type Cell = unknown;

export class FakeSheet {
  rows: Cell[][] = [];
  formulas = new Map<string, string>();
  maxRows = 1000;
  maxColumns = 26;
  protections: object[] = [];
  frozenRows = 0;

  constructor(public name: string) {}

  getName() {
    return this.name;
  }
  getMaxRows() {
    return this.maxRows;
  }
  getMaxColumns() {
    return this.maxColumns;
  }
  insertColumnsAfter(_after: number, n: number) {
    this.maxColumns += n;
  }
  getLastRow() {
    for (let r = this.rows.length - 1; r >= 0; r--) {
      if ((this.rows[r] ?? []).some((v) => v !== '' && v != null)) return r + 1;
    }
    return 0;
  }
  getLastColumn() {
    let last = 0;
    for (const row of this.rows) {
      row.forEach((v, i) => {
        if (v !== '' && v != null) last = Math.max(last, i + 1);
      });
    }
    return last;
  }
  setFrozenRows(n: number) {
    this.frozenRows = n;
  }
  getProtections() {
    return this.protections;
  }
  protect() {
    const p = { setDescription: () => p, setWarningOnly: () => p };
    this.protections.push(p);
    return p;
  }
  clear() {
    this.rows = [];
    this.formulas.clear();
  }
  appendRow(values: Cell[]) {
    this.rows.splice(this.getLastRow(), 0, [...values]);
  }
  deleteRows(start: number, n: number) {
    this.rows.splice(start - 1, n);
  }
  getRange(a: number | string, col?: number, numRows = 1, numCols = 1) {
    let row: number;
    if (typeof a === 'string') {
      const m = /^([A-Z]+)(\d+)$/.exec(a)!;
      col = m[1]!.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
      row = Number(m[2]);
    } else {
      row = a;
    }
    return new FakeRange(this, row, col!, numRows, numCols);
  }
  get(r: number, c: number): Cell {
    return this.rows[r - 1]?.[c - 1] ?? '';
  }
  set(r: number, c: number, v: Cell) {
    while (this.rows.length < r) this.rows.push([]);
    const row = this.rows[r - 1]!;
    while (row.length < c) row.push('');
    row[c - 1] = v;
  }
  /** Header row as strings. */
  headers(): string[] {
    return (this.rows[0] ?? []).map(String);
  }
}

class FakeRange {
  constructor(
    private sheet: FakeSheet,
    private row: number,
    private col: number,
    private numRows: number,
    private numCols: number,
  ) {}
  getValues() {
    const out: Cell[][] = [];
    for (let r = 0; r < this.numRows; r++) {
      const line: Cell[] = [];
      for (let c = 0; c < this.numCols; c++) line.push(this.sheet.get(this.row + r, this.col + c));
      out.push(line);
    }
    return out;
  }
  setValues(values: Cell[][]) {
    values.forEach((line, r) => line.forEach((v, c) => this.sheet.set(this.row + r, this.col + c, v)));
    return this;
  }
  getValue() {
    return this.sheet.get(this.row, this.col);
  }
  setValue(v: Cell) {
    this.sheet.set(this.row, this.col, v);
    return this;
  }
  setFormula(f: string) {
    this.sheet.formulas.set(`${this.row},${this.col}`, f);
    return this;
  }
  setFontWeight() {
    return this;
  }
  setNumberFormat() {
    return this;
  }
  setBackground() {
    return this;
  }
}

export class FakeSpreadsheet {
  sheets: FakeSheet[] = [];
  getSheetByName(name: string) {
    return this.sheets.find((s) => s.name === name) ?? null;
  }
  insertSheet(name: string, index: number) {
    const sheet = new FakeSheet(name);
    this.sheets.splice(index, 0, sheet);
    return sheet;
  }
}

/** Installs a fresh fake as the global SpreadsheetApp and returns it. */
export function installFakeSpreadsheet(): FakeSpreadsheet {
  const ss = new FakeSpreadsheet();
  (globalThis as Record<string, unknown>).SpreadsheetApp = {
    getActiveSpreadsheet: () => ss,
    ProtectionType: { SHEET: 'SHEET' },
  };
  return ss;
}

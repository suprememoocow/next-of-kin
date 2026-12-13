import { describe, expect, it } from 'vitest';
import { fromSheetCell, safeToken, toSheetCell } from '../../src/server/sanitize';

describe('toSheetCell', () => {
  it('leaves empty values empty', () => {
    expect(toSheetCell('')).toBe('');
  });

  it('quote-prefixes ordinary text so Sheets keeps it as text', () => {
    expect(toSheetCell('0821234567')).toBe("'0821234567");
    expect(toSheetCell('1990-05-17')).toBe("'1990-05-17");
  });

  it.each(['=HYPERLINK("http://evil","x")', '+SUM(1,2)', '-2+3', '@cmd', '\t=1', '\r=1'])(
    'escapes formula-like value %j with a visible apostrophe',
    (value) => {
      expect(toSheetCell(value)).toBe(`''${value}`);
    },
  );

  it('does not add a visible apostrophe to international phone numbers', () => {
    expect(toSheetCell('+27 82 123 4567', { type: 'tel' })).toBe("'+27 82 123 4567");
  });
});

describe('fromSheetCell', () => {
  it('strips one leading apostrophe', () => {
    expect(fromSheetCell("'=1")).toBe('=1');
    expect(fromSheetCell('plain')).toBe('plain');
    expect(fromSheetCell(null)).toBe('');
  });
});

describe('safeToken', () => {
  it('accepts UUIDs and versions', () => {
    expect(safeToken('1b4e28ba-2fa1-11d2-883f-0016d3cca427', 64)).toBe('1b4e28ba-2fa1-11d2-883f-0016d3cca427');
    expect(safeToken('2026-12-13', 20)).toBe('2026-12-13');
  });
  it('rejects anything else', () => {
    expect(safeToken('', 64)).toBeNull();
    expect(safeToken('=1', 64)).toBeNull();
    expect(safeToken('a'.repeat(65), 64)).toBeNull();
    expect(safeToken(42, 64)).toBeNull();
  });
});

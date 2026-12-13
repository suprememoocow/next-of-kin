import { describe, expect, it } from 'vitest';
import { FIELDS, parseMemberNumberMode, resolveFields, sheetHeaders } from '../../src/shared/fields';

describe('resolveFields', () => {
  it('omits the member number by default', () => {
    expect(resolveFields().map((f) => f.id)).not.toContain('memberNumber');
    expect(resolveFields({ memberNumber: 'off' }).map((f) => f.id)).not.toContain('memberNumber');
  });

  it('includes an optional member number with a custom label', () => {
    const field = resolveFields({ memberNumber: 'optional', memberNumberLabel: 'parkrun barcode' }).find(
      (f) => f.id === 'memberNumber',
    );
    expect(field).toMatchObject({ required: false, label: 'parkrun barcode', header: 'Member number' });
  });

  it('makes the member number required when configured', () => {
    const field = resolveFields({ memberNumber: 'required' }).find((f) => f.id === 'memberNumber');
    expect(field?.required).toBe(true);
    expect(field?.label).toBe('Club membership number');
  });

  it('has unique ids and headers', () => {
    expect(new Set(FIELDS.map((f) => f.id)).size).toBe(FIELDS.length);
    expect(new Set(FIELDS.map((f) => f.header)).size).toBe(FIELDS.length);
  });
});

describe('parseMemberNumberMode', () => {
  it.each([
    ['required', 'required'],
    [' Optional ', 'optional'],
    ['off', 'off'],
    ['yes', 'off'],
    [null, 'off'],
    [undefined, 'off'],
  ])('%s -> %s', (input, expected) => {
    expect(parseMemberNumberMode(input)).toBe(expected);
  });
});

describe('sheetHeaders', () => {
  it('wraps field headers with metadata columns', () => {
    const headers = sheetHeaders();
    expect(headers.slice(0, 2)).toEqual(['Timestamp', 'Submission ID']);
    expect(headers.slice(-2)).toEqual(['Consent version', 'Schema version']);
    expect(headers).not.toContain('Member number');
  });

  it('adds the member number column when enabled', () => {
    expect(sheetHeaders({ memberNumber: 'optional' })).toContain('Member number');
  });
});

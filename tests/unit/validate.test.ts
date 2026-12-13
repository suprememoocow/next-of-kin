import { describe, expect, it } from 'vitest';
import { resolveFields } from '../../src/shared/fields';
import { ageOn, isValidPhone, validateSubmission } from '../../src/shared/validate';
import { validPayload } from './fixtures';

const NOW = new Date('2026-12-13T10:00:00Z');

const fields = resolveFields();

describe('validateSubmission', () => {
  it('accepts a valid submission and normalises values', () => {
    const { values, errors } = validateSubmission(validPayload({ fullName: '  Thandi   Nkosi ' }), fields, NOW);
    expect(errors).toEqual({});
    expect(values.fullName).toBe('Thandi Nkosi');
    expect(values.email).toBe('thandi@example.co.za');
    expect(values.consentAdult).toBe('Yes');
    expect(values.contact2Name).toBe('');
  });

  it('requires the core fields and consents', () => {
    const { errors } = validateSubmission({}, fields, NOW);
    expect(Object.keys(errors).sort()).toEqual(
      [
        'fullName',
        'email',
        'mobile',
        'contact1Name',
        'contact1Relationship',
        'contact1Mobile',
        'consentProcessing',
        'consentAdult',
        'consentContactsInformed',
      ].sort(),
    );
    expect(errors.consentAdult).toMatch(/tick/i);
  });

  it('only requires second-contact fields once any is filled', () => {
    expect(validateSubmission(validPayload(), fields, NOW).errors).toEqual({});
    const { errors } = validateSubmission(validPayload({ contact2Relationship: 'Sister' }), fields, NOW);
    expect(Object.keys(errors).sort()).toEqual(['contact2Mobile', 'contact2Name']);
  });

  it('only requires scheme and number once any medical aid field is filled', () => {
    const { errors } = validateSubmission(validPayload({ medicalAidPlan: 'Classic Saver' }), fields, NOW);
    expect(Object.keys(errors).sort()).toEqual(['medicalAidNumber', 'medicalAidScheme']);
  });

  it('rejects bad emails, phones, dates and select values', () => {
    const { errors } = validateSubmission(
      validPayload({ email: 'nope', mobile: '12345', dateOfBirth: '1990-02-30', bloodType: 'Z' }),
      fields,
      NOW,
    );
    expect(Object.keys(errors).sort()).toEqual(['bloodType', 'dateOfBirth', 'email', 'mobile']);
  });

  it('rejects members under 18', () => {
    const { errors } = validateSubmission(validPayload({ dateOfBirth: '2008-12-14' }), fields, NOW);
    expect(errors.dateOfBirth).toMatch(/18 or older/);
    expect(validateSubmission(validPayload({ dateOfBirth: '2008-12-13' }), fields, NOW).errors).toEqual({});
  });

  it('enforces max lengths', () => {
    const { errors } = validateSubmission(validPayload({ fullName: 'x'.repeat(121) }), fields, NOW);
    expect(errors.fullName).toMatch(/120 characters/);
  });

  it('keeps line breaks in multi-line fields', () => {
    const { values } = validateSubmission(validPayload({ allergies: ' Bees \r\n\r\n\r\n Peanuts ' }), fields, NOW);
    expect(values.allergies).toBe('Bees\n\nPeanuts');
  });

  it('treats only real "true" values as ticked', () => {
    const { errors } = validateSubmission(validPayload({ consentAdult: 'false' }), fields, NOW);
    expect(errors.consentAdult).toBeDefined();
  });

  it('ignores member numbers when the club has them off', () => {
    const { values, errors } = validateSubmission(validPayload({ memberNumber: 'ABC1' }), fields, NOW);
    expect(errors).toEqual({});
    expect(values).not.toHaveProperty('memberNumber');
  });

  it('requires member numbers when the club requires them', () => {
    const required = resolveFields({ memberNumber: 'required' });
    expect(validateSubmission(validPayload(), required, NOW).errors.memberNumber).toBeDefined();
    expect(validateSubmission(validPayload({ memberNumber: 'CL-042' }), required, NOW).errors).toEqual({});
  });
});

describe('isValidPhone', () => {
  it.each(['0821234567', '082 123 4567', '(011) 555-1234', '+27821234567', '+44 7700 900123', '0027821234567'])(
    'accepts %s',
    (v) => expect(isValidPhone(v)).toBe(true),
  );
  it.each(['', '12345', '082123456', 'call me', '+27', '=1+1'])('rejects %s', (v) =>
    expect(isValidPhone(v)).toBe(false),
  );
});

describe('ageOn', () => {
  it('counts whole years', () => {
    expect(ageOn('2000-12-13', NOW)).toBe(26);
    expect(ageOn('2000-12-14', NOW)).toBe(25);
    expect(ageOn('not-a-date', NOW)).toBeNull();
  });
});

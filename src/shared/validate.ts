import { SECTIONS, type FieldDef } from './fields';

export type Payload = Record<string, unknown>;

export interface ValidationResult {
  /** Normalised values for every field, keyed by field id. Checkboxes become "Yes" or "". */
  values: Record<string, string>;
  /** Error messages keyed by field id. Empty when the submission is valid. */
  errors: Record<string, string>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Strips the separators people commonly type in phone numbers. */
export function phoneDigits(value: string): string {
  return value.replace(/[\s\-().]/g, '');
}

/** Accepts SA numbers (0821234567) and international numbers (+27821234567, +447700900123). */
export function isValidPhone(value: string): boolean {
  const digits = phoneDigits(value);
  return /^0\d{9}$/.test(digits) || /^\+\d{9,15}$/.test(digits) || /^00\d{9,15}$/.test(digits);
}

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value);
}

/** Age in whole years on `now`, or null if `value` is not a real YYYY-MM-DD date. */
export function ageOn(value: string, now: Date): number | null {
  const m = DATE_RE.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  let age = now.getUTCFullYear() - year;
  const beforeBirthday =
    now.getUTCMonth() + 1 < month || (now.getUTCMonth() + 1 === month && now.getUTCDate() < day);
  if (beforeBirthday) age -= 1;
  return age;
}

function normaliseText(raw: unknown, multiline: boolean): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) raw = String(raw);
  if (typeof raw !== 'string') return '';
  const unixNewlines = raw.replace(/\r\n?/g, '\n');
  if (multiline) {
    // Keep line breaks, but trim each line and drop runs of blank lines.
    return unixNewlines
      .split('\n')
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  return unixNewlines.replace(/\s+/g, ' ').trim();
}

function normaliseCheckbox(raw: unknown): string {
  return raw === true || raw === 'true' || raw === 'Yes' || raw === 'on' ? 'Yes' : '';
}

function checkField(field: FieldDef, value: string, now: Date): string | null {
  if (value.length > field.maxLength) {
    return `Must be ${field.maxLength} characters or fewer.`;
  }
  switch (field.type) {
    case 'email':
      return isValidEmail(value) ? null : 'Enter a valid email address, like name@example.com.';
    case 'tel':
      return isValidPhone(value) ? null : 'Enter a valid phone number, like 082 123 4567 or +27 82 123 4567.';
    case 'date': {
      const age = ageOn(value, now);
      if (age === null) return 'Enter a valid date.';
      if (age < 0 || age > 120) return 'Enter a valid date of birth.';
      if (age < 18) return 'You must be 18 or older to register using this form.';
      return null;
    }
    case 'select':
      return field.options?.includes(value) ? null : 'Choose one of the options.';
    default:
      return null;
  }
}

/**
 * Validates and normalises a submission against the given fields.
 * Used by the widget before sending and by the server before writing.
 */
export function validateSubmission(
  payload: Payload,
  fields: readonly FieldDef[],
  now: Date = new Date(),
): ValidationResult {
  const values: Record<string, string> = {};
  const errors: Record<string, string> = {};

  for (const field of fields) {
    const raw = payload[field.id];
    let value =
      field.type === 'checkbox' ? normaliseCheckbox(raw) : normaliseText(raw, field.type === 'textarea');
    // Email is the member key, so compare it case-insensitively by storing it lower-cased.
    if (field.type === 'email') value = value.toLowerCase();
    values[field.id] = value;
  }

  const groupHasValue = new Map<string, boolean>();
  for (const section of SECTIONS) {
    if (!section.optionalGroup) continue;
    groupHasValue.set(
      section.id,
      fields.some((f) => f.section === section.id && values[f.id] !== ''),
    );
  }

  for (const field of fields) {
    const value = values[field.id] ?? '';
    const required = field.required || (field.requiredInGroup && groupHasValue.get(field.section));
    if (value === '') {
      if (required) {
        errors[field.id] =
          field.type === 'checkbox' ? 'Tick this box to continue.' : 'This field is required.';
      }
      continue;
    }
    const error = checkField(field, value, now);
    if (error) errors[field.id] = error;
  }

  return { values, errors };
}

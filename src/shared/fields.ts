/**
 * Single source of truth for the form. The widget renders from this list and
 * the Apps Script server validates against it and derives sheet headers from it.
 */

export const SCHEMA_VERSION = 1;

export type FieldType = 'text' | 'email' | 'tel' | 'date' | 'textarea' | 'select' | 'checkbox';

export type SectionId = 'member' | 'contact1' | 'contact2' | 'medicalAid' | 'medical' | 'consent';

export type MemberNumberMode = 'off' | 'optional' | 'required';

export const MEMBER_NUMBER_MODES: readonly MemberNumberMode[] = ['off', 'optional', 'required'];

export function parseMemberNumberMode(value: unknown): MemberNumberMode {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return (MEMBER_NUMBER_MODES as readonly string[]).includes(v) ? (v as MemberNumberMode) : 'off';
}

export interface SectionDef {
  id: SectionId;
  title: string;
  description?: string;
  /**
   * The whole section may be left blank, but once any field in it is filled,
   * fields marked `requiredInGroup` become required.
   */
  optionalGroup?: boolean;
}

export interface FieldDef {
  /** Key used in the JSON payload. */
  id: string;
  /** Column header in the Google Sheet. */
  header: string;
  label: string;
  section: SectionId;
  type: FieldType;
  required?: boolean;
  /** Required only when the field's optional group has any value. */
  requiredInGroup?: boolean;
  maxLength: number;
  autocomplete?: string;
  hint?: string;
  options?: readonly string[];
  /** Set for fields a club can switch on or off. */
  configurable?: 'memberNumber';
}

export const SECTIONS: readonly SectionDef[] = [
  { id: 'member', title: 'Your details' },
  {
    id: 'contact1',
    title: 'Emergency contact',
    description: 'The person we should contact first if something happens to you.',
  },
  {
    id: 'contact2',
    title: 'Second emergency contact',
    description: 'Optional, but useful if we cannot reach your first contact.',
    optionalGroup: true,
  },
  {
    id: 'medicalAid',
    title: 'Medical aid',
    description: 'Optional. Leave blank if you do not have medical aid.',
    optionalGroup: true,
  },
  {
    id: 'medical',
    title: 'Medical information for first responders',
    description: 'Optional. Only include what would help someone treating you in an emergency.',
  },
  { id: 'consent', title: 'Consent' },
];

export const BLOOD_TYPES = ['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

export const FIELDS: readonly FieldDef[] = [
  // Member
  { id: 'fullName', header: 'Full name', label: 'Full name', section: 'member', type: 'text', required: true, maxLength: 120, autocomplete: 'name' },
  { id: 'email', header: 'Email', label: 'Email address', section: 'member', type: 'email', required: true, maxLength: 254, autocomplete: 'email', hint: 'If you submit this form again with the same email address, your new details replace the old ones.' },
  { id: 'mobile', header: 'Mobile', label: 'Mobile number', section: 'member', type: 'tel', required: true, maxLength: 20, autocomplete: 'tel' },
  { id: 'dateOfBirth', header: 'Date of birth', label: 'Date of birth', section: 'member', type: 'date', maxLength: 10, autocomplete: 'bday' },
  { id: 'memberNumber', header: 'Member number', label: 'Club membership number', section: 'member', type: 'text', maxLength: 40, configurable: 'memberNumber' },

  // Primary emergency contact
  { id: 'contact1Name', header: 'Contact 1 name', label: 'Name', section: 'contact1', type: 'text', required: true, maxLength: 120, autocomplete: 'off' },
  { id: 'contact1Relationship', header: 'Contact 1 relationship', label: 'Relationship to you', section: 'contact1', type: 'text', required: true, maxLength: 60, autocomplete: 'off', hint: 'For example: spouse, parent, friend' },
  { id: 'contact1Mobile', header: 'Contact 1 mobile', label: 'Mobile number', section: 'contact1', type: 'tel', required: true, maxLength: 20, autocomplete: 'off' },
  { id: 'contact1AltPhone', header: 'Contact 1 alt phone', label: 'Alternative phone number', section: 'contact1', type: 'tel', maxLength: 20, autocomplete: 'off' },

  // Secondary emergency contact
  { id: 'contact2Name', header: 'Contact 2 name', label: 'Name', section: 'contact2', type: 'text', requiredInGroup: true, maxLength: 120, autocomplete: 'off' },
  { id: 'contact2Relationship', header: 'Contact 2 relationship', label: 'Relationship to you', section: 'contact2', type: 'text', maxLength: 60, autocomplete: 'off' },
  { id: 'contact2Mobile', header: 'Contact 2 mobile', label: 'Mobile number', section: 'contact2', type: 'tel', requiredInGroup: true, maxLength: 20, autocomplete: 'off' },
  { id: 'contact2AltPhone', header: 'Contact 2 alt phone', label: 'Alternative phone number', section: 'contact2', type: 'tel', maxLength: 20, autocomplete: 'off' },

  // Medical aid
  { id: 'medicalAidScheme', header: 'Medical aid scheme', label: 'Medical aid scheme', section: 'medicalAid', type: 'text', requiredInGroup: true, maxLength: 80, autocomplete: 'off', hint: 'For example: Discovery Health, Bonitas, Momentum' },
  { id: 'medicalAidPlan', header: 'Medical aid plan', label: 'Plan or option', section: 'medicalAid', type: 'text', maxLength: 80, autocomplete: 'off' },
  { id: 'medicalAidNumber', header: 'Medical aid number', label: 'Membership number', section: 'medicalAid', type: 'text', requiredInGroup: true, maxLength: 40, autocomplete: 'off' },
  { id: 'medicalAidPrincipal', header: 'Medical aid principal member', label: 'Principal member', section: 'medicalAid', type: 'text', maxLength: 120, autocomplete: 'off', hint: 'Only if the main member is someone other than you' },
  { id: 'medicalAidDependantCode', header: 'Medical aid dependant code', label: 'Dependant code', section: 'medicalAid', type: 'text', maxLength: 10, autocomplete: 'off' },

  // Medical information
  { id: 'allergies', header: 'Allergies', label: 'Allergies', section: 'medical', type: 'textarea', maxLength: 1000, hint: 'Include medication, food and insect-sting allergies' },
  { id: 'conditions', header: 'Medical conditions', label: 'Medical conditions', section: 'medical', type: 'textarea', maxLength: 1000, hint: 'For example: asthma, diabetes, epilepsy, heart conditions' },
  { id: 'medication', header: 'Medication', label: 'Current medication', section: 'medical', type: 'textarea', maxLength: 1000 },
  { id: 'bloodType', header: 'Blood type', label: 'Blood type', section: 'medical', type: 'select', maxLength: 7, options: BLOOD_TYPES },
  { id: 'medicalNotes', header: 'Medical notes', label: 'Anything else first responders should know', section: 'medical', type: 'textarea', maxLength: 1000 },

  // Consent (labels live in consent.ts because they include the club name)
  { id: 'consentProcessing', header: 'Consent: processing', label: '', section: 'consent', type: 'checkbox', required: true, maxLength: 3 },
  { id: 'consentAdult', header: 'Consent: 18 or older', label: '', section: 'consent', type: 'checkbox', required: true, maxLength: 3 },
  { id: 'consentContactsInformed', header: 'Consent: contacts informed', label: '', section: 'consent', type: 'checkbox', required: true, maxLength: 3 },
];

export interface FieldOptions {
  memberNumber: MemberNumberMode;
  memberNumberLabel?: string;
}

export const DEFAULT_FIELD_OPTIONS: FieldOptions = { memberNumber: 'off' };

/** Returns the fields that apply to a club, with per-club settings applied. */
export function resolveFields(options: FieldOptions = DEFAULT_FIELD_OPTIONS): FieldDef[] {
  const result: FieldDef[] = [];
  for (const field of FIELDS) {
    if (field.configurable === 'memberNumber') {
      if (options.memberNumber === 'off') continue;
      const label = options.memberNumberLabel?.trim();
      result.push({
        ...field,
        required: options.memberNumber === 'required',
        ...(label ? { label } : {}),
      });
      continue;
    }
    result.push(field);
  }
  return result;
}

/** Columns written before and after the form fields in the Submissions sheet. */
export const META_HEADERS_BEFORE = ['Timestamp', 'Submission ID'] as const;
export const META_HEADERS_AFTER = ['Consent version', 'Schema version'] as const;

/** All sheet headers for a club, in display order. */
export function sheetHeaders(options: FieldOptions = DEFAULT_FIELD_OPTIONS): string[] {
  return [
    ...META_HEADERS_BEFORE,
    ...resolveFields(options).map((f) => f.header),
    ...META_HEADERS_AFTER,
  ];
}

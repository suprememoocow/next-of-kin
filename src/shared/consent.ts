/**
 * Consent wording. Changing the meaning of any of these texts must bump
 * CONSENT_VERSION so the sheet records which wording a member agreed to.
 */

export const CONSENT_VERSION = '2026-12-13';

export interface ConsentText {
  id: 'consentProcessing' | 'consentAdult' | 'consentContactsInformed';
  /** Names the checkbox in the error summary. */
  shortLabel: string;
  /** Plain text. `{club}` is replaced with the club name. */
  text: string;
  /** Whether a link to the club's privacy notice follows the text. */
  linkPrivacyNotice?: boolean;
}

export const CONSENTS: readonly ConsentText[] = [
  {
    id: 'consentProcessing',
    shortLabel: 'Consent to use your information',
    text:
      'I consent to {club} storing and using my personal information, including the health ' +
      'information above, only to help me and contact my emergency contacts if I am injured or ' +
      'unwell during club activities. I understand the information is stored in Google Sheets, on ' +
      'servers that may be outside South Africa. I can withdraw my consent, or ask for my ' +
      'information to be corrected or deleted, at any time.',
    linkPrivacyNotice: true,
  },
  { id: 'consentAdult', shortLabel: 'Age confirmation', text: 'I am 18 years or older.' },
  {
    id: 'consentContactsInformed',
    shortLabel: 'Emergency contacts informed',
    text: 'I have told my emergency contacts that I am giving their details to {club} for this purpose.',
  },
];

export function consentText(consent: ConsentText, clubName: string): string {
  return consent.text.replaceAll('{club}', clubName.trim() || 'the club');
}

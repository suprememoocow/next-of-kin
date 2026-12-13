/** A submission that passes validation, as the widget would send it. */
export function validPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    fullName: 'Thandi Nkosi',
    email: 'Thandi@Example.co.za',
    mobile: '082 123 4567',
    dateOfBirth: '1990-05-17',
    contact1Name: 'Sipho Nkosi',
    contact1Relationship: 'Husband',
    contact1Mobile: '+27 83 765 4321',
    allergies: 'Penicillin',
    bloodType: 'O+',
    consentProcessing: true,
    consentAdult: true,
    consentContactsInformed: true,
    ...overrides,
  };
}

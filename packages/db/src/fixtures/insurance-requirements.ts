import { INSURANCE_REQUIREMENT_DRAFT } from '@travelapp/core';

/** The 29 Schengen states (visa guide spec). */
export const SCHENGEN_STATES = [
  'AT',
  'BE',
  'BG',
  'CH',
  'CZ',
  'DE',
  'DK',
  'EE',
  'ES',
  'FI',
  'FR',
  'GR',
  'HR',
  'HU',
  'IS',
  'IT',
  'LI',
  'LT',
  'LU',
  'LV',
  'MT',
  'NL',
  'NO',
  'PL',
  'PT',
  'RO',
  'SE',
  'SI',
  'SK',
] as const;

/**
 * Draft requirement rows (Schengen visa: medical travel insurance of at least 30 000 EUR).
 * Drafts are never shown to users: an admin checks the official source and verifies each row.
 */
export const insuranceRequirementDrafts = SCHENGEN_STATES.map((code) => ({
  destinationCode: code,
  required: true,
  minMedicalCover: 30_000,
  coverCurrency: 'EUR',
  appliesTo: ['visa_required' as const],
  text: {
    az: 'Şengen vizası üçün ən azı {amount} tibbi sığorta tələb olunur.',
    en: 'A Schengen visa requires medical travel insurance of at least {amount}.',
    ru: 'Для шенгенской визы нужна медицинская страховка не менее {amount}.',
    tr: 'Schengen vizesi için en az {amount} tutarında sağlık sigortası gerekir.',
  },
  sourceUrl: 'https://eur-lex.europa.eu/eli/reg/2009/810/oj',
  lastVerifiedAt: new Date('2000-01-01T00:00:00Z'),
  verifiedBy: INSURANCE_REQUIREMENT_DRAFT,
}));

import { PASSPORT_RULE_DRAFT } from '@travelapp/core';
import type { PrismaClient } from '../generated/prisma/client';
import { SCHENGEN_STATES } from './insurance-requirements';

/**
 * Passport-validity drafts for the AZ passport, only from rule texts already in the repo with
 * their source (spec 2026-12-27). Drafts are never shown to users: an admin opens the source,
 * confirms or corrects the rule and clicks "Təsdiqlə". TR / GE: no validity stated → no rule.
 */
const EU_VISA_CODE =
  'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02009R0810-20200202';
const GOV_UK_VISITOR = 'https://www.gov.uk/standard-visitor';
const MFA_AZ = 'https://mfa.gov.az/en/category/visa/visa-free-countries';
const VIZAM = 'https://vizam.az/en/blog/auto-2026-visa-free-countries-for-azerbaijani-citizens';
const DRAFT_DATE = new Date('2000-01-01T00:00:00Z');
const BASIS_NOTE =
  'Basis not stated in source ("ən azı 6 ay etibarlı") — confirm arrival vs departure.';

const draft = (
  destinationCode: string,
  r: {
    basis: 'arrival' | 'departure';
    extraMonths: number;
    blankPages?: number | null;
    sourceUrl: string;
    reviewNote?: string | null;
  },
) => ({
  passportCountryCode: 'AZ',
  destinationCode,
  basis: r.basis,
  extraMonths: r.extraMonths,
  blankPages: r.blankPages ?? null,
  idCardAccepted: false,
  reviewNote: r.reviewNote ?? null,
  sourceUrl: r.sourceUrl,
  lastVerifiedAt: DRAFT_DATE,
  verifiedBy: PASSPORT_RULE_DRAFT,
});

export const passportRuleDrafts = [
  // Visa Code art. 12: valid ≥ 3 months after the intended departure, 2 blank pages.
  ...SCHENGEN_STATES.map((code) =>
    draft(code, { basis: 'departure', extraMonths: 3, blankPages: 2, sourceUrl: EU_VISA_CODE }),
  ),
  // GOV.UK Standard Visitor: "valid for the whole of your stay".
  draft('GB', { basis: 'departure', extraMonths: 0, sourceUrl: GOV_UK_VISITOR }),
  // Entry checklists: "Pasport (ən azı 6 ay etibarlı)".
  draft('AE', { basis: 'arrival', extraMonths: 6, sourceUrl: MFA_AZ, reviewNote: BASIS_NOTE }),
  draft('CN', { basis: 'arrival', extraMonths: 6, sourceUrl: MFA_AZ, reviewNote: BASIS_NOTE }),
  draft('EC', { basis: 'arrival', extraMonths: 6, sourceUrl: VIZAM, reviewNote: BASIS_NOTE }),
];

/** Creates missing drafts only; rows admins added or verified are never touched. */
export async function seedPassportRuleDrafts(prisma: PrismaClient) {
  let created = 0;
  for (const r of passportRuleDrafts) {
    const key = { passportCountryCode: r.passportCountryCode, destinationCode: r.destinationCode };
    if (
      await prisma.passportValidityRule.findUnique({
        where: { passportCountryCode_destinationCode: key },
      })
    )
      continue;
    if (!(await prisma.country.findUnique({ where: { code: r.destinationCode } }))) continue;
    await prisma.passportValidityRule.create({ data: r });
    created++;
  }
  return created;
}

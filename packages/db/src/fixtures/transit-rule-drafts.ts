import { createHash } from 'node:crypto';
import { TRANSIT_SEED_VERIFIER, type TransitRuleType } from '@travelapp/core';
import type { PrismaClient } from '../generated/prisma/client';

/**
 * Transit rule drafts (spec 2026-12-31-transit-visa, "Seed drafts"). Every row is a PROPOSAL:
 * `verifiedBy: "seed-draft"`, never shown to users. The admin opens the official page in the
 * note, confirms or corrects the row and clicks "Təsdiqlə və dərc et". Where nothing reliable
 * is known the type stays null ("needs admin input"). Only official sources: EUR-Lex / European
 * Commission, national ministries, gov.uk, travel.state.gov / cbp.gov, canada.ca, official
 * Türkiye / UAE / Qatar / Azerbaijan pages. Never consulates' booking systems, VFS, TLS, BLS or
 * Wikipedia.
 */

export const TRANSIT_PASSPORTS = ['AZ', 'UZ', 'KZ', 'KG', 'GE', 'TR'] as const;
const DRAFT_DATE = new Date('2000-01-01T00:00:00Z');

export const TRANSIT_SOURCES = {
  visaCode: 'https://eur-lex.europa.eu/eli/reg/2009/810/oj',
  annex7b:
    'https://home-affairs.ec.europa.eu/document/download/7337515c-60a1-4510-b639-80de714f543e_en',
  etias: 'https://travel-europe.europa.eu/etias_en',
  DE: 'https://www.auswaertiges-amt.de/en/visa-service',
  FR: 'https://www.diplomatie.gouv.fr/en/coming-to-france/getting-a-visa/',
  NL: 'https://www.netherlandsworldwide.nl/visa-the-netherlands/airport-transit-visa',
  AT: 'https://www.bmeia.gv.at/en/travel-stay/entry-and-residence-in-austria/',
  PL: 'https://www.gov.pl/web/diplomacy/visas',
  gbTransit: 'https://www.gov.uk/transit-visa',
  gbEta: 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta',
  usTransit:
    'https://travel.state.gov/content/travel/en/us-visas/other-visa-categories/transit-visa.html',
  usEsta: 'https://www.cbp.gov/travel/international-visitors/esta',
  caTransit:
    'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/transit.html',
  tr: 'https://www.mfa.gov.tr/visa-information-for-foreigners.en.mfa',
  ae: 'https://u.ae/en/information-and-services/visa-and-emirates-id',
  qa: 'https://portal.moi.gov.qa/',
  az: 'https://migration.gov.az/en',
} as const;

/**
 * EC Annex 7B (national ATV lists, the PDF at `annex7b`, read 31 Dec 2026 by the drafting agent;
 * column positions read from the PDF layout, so every mark must be confirmed by eye):
 * Turkey ~ BE, CZ, DE, ES, FR, CY, NL, NO, CH; Uzbekistan ~ BE, ES, FR, IT, PT, RO. AZ, KZ, KG,
 * GE were not found in that list.
 */
const ANNEX_7B: Record<string, readonly string[]> = {
  TR: ['DE', 'FR', 'NL'],
  UZ: ['FR'],
};

export interface TransitRuleDraft {
  passportCountryCode: string;
  placeKind: 'area' | 'country' | 'airport';
  areaCode: string | null;
  countryCode: string | null;
  airportCode: string | null;
  scenario: 'airside' | 'landside' | 'both';
  type: TransitRuleType | null;
  maxHours: number | null;
  exemptVisas: string[];
  exemptResidence: string[];
  sourceUrl: string;
  adminNote: string;
  lastVerifiedAt: Date;
  verifiedBy: string;
}

/** Pages the drafting agent could open on 31 Dec 2026; every other URL is an unopened candidate. */
const OPENED: ReadonlySet<string> = new Set([
  TRANSIT_SOURCES.annex7b,
  TRANSIT_SOURCES.gbTransit,
  TRANSIT_SOURCES.DE,
]);
const CANDIDATE_NOTE = ' Source URL is a candidate the drafting agent could not open: confirm it.';

const row = (
  r: Partial<TransitRuleDraft> &
    Pick<
      TransitRuleDraft,
      'passportCountryCode' | 'placeKind' | 'scenario' | 'sourceUrl' | 'adminNote'
    >,
): TransitRuleDraft => ({
  areaCode: null,
  countryCode: null,
  airportCode: null,
  type: null,
  maxHours: null,
  exemptVisas: [],
  exemptResidence: [],
  lastVerifiedAt: DRAFT_DATE,
  verifiedBy: TRANSIT_SEED_VERIFIER,
  ...r,
  adminNote: (r.adminNote + (OPENED.has(r.sourceUrl) ? '' : CANDIDATE_NOTE)).slice(0, 500),
});

const others = (except: string) => TRANSIT_PASSPORTS.filter((p) => p !== except);

function build(): TransitRuleDraft[] {
  const out: TransitRuleDraft[] = [];
  // 1. Schengen area, airside (the common list: Visa Code Annex IV).
  out.push(
    row({
      passportCountryCode: 'UZ',
      placeKind: 'area',
      areaCode: 'SCHENGEN',
      scenario: 'airside',
      type: 'airside_visa_required',
      exemptVisas: ['SCHENGEN', 'US', 'CA', 'JP'],
      exemptResidence: ['EEA', 'US', 'CA', 'JP'],
      sourceUrl: TRANSIT_SOURCES.visaCode,
      adminNote:
        'UNVERIFIED research claim (UDI copy of Annex 12): UZ on the COMMON ATV list. Check Visa Code Annex IV on EUR-Lex. EC Annex 7B shows UZ on NATIONAL lists only (~BE, ES, FR, IT, PT, RO); if Annex IV does not list UZ, delete this row. Exemptions: Art. 3(5).',
    }),
  );
  for (const p of ['AZ', 'KZ', 'KG', 'TR'])
    out.push(
      row({
        passportCountryCode: p,
        placeKind: 'area',
        areaCode: 'SCHENGEN',
        scenario: 'airside',
        sourceUrl: TRANSIT_SOURCES.visaCode,
        adminNote: `Needs admin input: confirm Visa Code Annex IV (common ATV list) does not include ${p}; if not listed, set type airside_ok. National additions are separate country rows.`,
      }),
    );
  out.push(
    row({
      passportCountryCode: 'GE',
      placeKind: 'area',
      areaCode: 'SCHENGEN',
      scenario: 'airside',
      sourceUrl: TRANSIT_SOURCES.visaCode,
      adminNote:
        'Needs admin input: GE is visa-free for Schengen (VisaRule), so the engine derives "ok" once that rule exists. Confirm, and add an ETIAS rule with validFrom only when the EC page gives the official start date.',
    }),
  );
  // 2. National ATV additions of the main hub states.
  for (const state of ['DE', 'FR', 'NL', 'AT', 'PL'] as const)
    for (const p of TRANSIT_PASSPORTS) {
      const listed = ANNEX_7B[p]?.includes(state);
      out.push(
        row({
          passportCountryCode: p,
          placeKind: 'country',
          countryCode: state,
          scenario: 'airside',
          type: listed ? 'airside_visa_required' : null,
          exemptVisas: listed ? ['SCHENGEN', 'US', 'CA', 'JP'] : [],
          exemptResidence: listed ? ['EEA', 'US', 'CA', 'JP'] : [],
          sourceUrl: TRANSIT_SOURCES[state],
          adminNote: listed
            ? `Proposed from EC Annex 7B (${TRANSIT_SOURCES.annex7b}): ${p} appears under ${state}. Confirm the column and the national exemptions on the ministry page, then publish with that source.`
            : `Needs admin input: check ${state}'s national ATV additions (EC Annex 7B and the ministry page). ${p} was not found under ${state} in Annex 7B; delete this row if it equals the Schengen area row.`,
        }),
      );
    }
  // 3. United Kingdom.
  for (const p of TRANSIT_PASSPORTS) {
    out.push(
      row({
        passportCountryCode: p,
        placeKind: 'country',
        countryCode: 'GB',
        scenario: 'airside',
        sourceUrl: TRANSIT_SOURCES.gbTransit,
        adminNote:
          'Needs admin input: check the Direct Airside Transit visa list (Immigration Rules Appendix Visitor: DATV nationals). gov.uk/transit-visa: no transit visa needed with a valid ETA, Standard Visitor or Marriage Visitor visa, EU Settlement Scheme family permit or Home Office travel document — put the matching codes in the exemptions. ETA rows only if this passport is ETA-eligible (gov.uk ETA guidance).',
      }),
      row({
        passportCountryCode: p,
        placeKind: 'country',
        countryCode: 'GB',
        scenario: 'landside',
        sourceUrl: TRANSIT_SOURCES.gbTransit,
        adminNote:
          'Needs admin input: Visitor in Transit visa (leaving within 48 h through border control) vs the transit-without-visa concession and its exemptions (e.g. valid AU/CA/NZ/US/EEA visas — confirm on gov.uk). Over 48 h: Standard Visitor visa.',
      }),
    );
  }
  // 4. United States: no airside transit (everyone goes through CBP).
  for (const p of TRANSIT_PASSPORTS)
    out.push(
      row({
        passportCountryCode: p,
        placeKind: 'country',
        countryCode: 'US',
        scenario: 'both',
        type: 'landside_visa_required',
        sourceUrl: TRANSIT_SOURCES.usTransit,
        adminNote: `Proposed: C-1 transit or B visa needed (no airside transit in the US). Confirm on travel.state.gov that ${p} is not a Visa Waiver Program country (cbp.gov ESTA page). travel.state.gov answered 403 to the drafting agent; open it by hand.`,
      }),
    );
  // 5. Canada.
  for (const p of TRANSIT_PASSPORTS)
    out.push(
      row({
        passportCountryCode: p,
        placeKind: 'country',
        countryCode: 'CA',
        scenario: 'both',
        sourceUrl: TRANSIT_SOURCES.caTransit,
        adminNote:
          'Needs admin input: transit visa vs eTA vs Transit Without Visa / China Transit Program eligibility (IRCC transit page). Add canada.ca to the guide source hosts first.',
      }),
    );
  // 6. Türkiye, UAE, Qatar, Azerbaijan hubs (airside; landside comes from the visa rule).
  for (const p of others('TR'))
    out.push(
      row({
        passportCountryCode: p,
        placeKind: 'country',
        countryCode: 'TR',
        scenario: 'airside',
        sourceUrl: TRANSIT_SOURCES.tr,
        adminNote:
          'Needs admin input: confirm the airside transit rule at IST / SAW on the MFA page (landside is derived from the visa rule). Add mfa.gov.tr to the guide source hosts first.',
      }),
    );
  for (const p of TRANSIT_PASSPORTS) {
    out.push(
      row({
        passportCountryCode: p,
        placeKind: 'country',
        countryCode: 'AE',
        scenario: 'airside',
        sourceUrl: TRANSIT_SOURCES.ae,
        adminNote:
          'Needs admin input: confirm the airside rule and the 48 / 96 h transit visa options (u.ae, icp.gov.ae, gdrfad.gov.ae). Hosts were not reachable from the drafting agent.',
      }),
      row({
        passportCountryCode: p,
        placeKind: 'country',
        countryCode: 'QA',
        scenario: 'airside',
        sourceUrl: TRANSIT_SOURCES.qa,
        adminNote:
          'Needs admin input: confirm the airside transit rule at DOH (MOI portal, visitqatar.com official board). Hosts were not reachable from the drafting agent.',
      }),
    );
  }
  for (const p of others('AZ'))
    out.push(
      row({
        passportCountryCode: p,
        placeKind: 'country',
        countryCode: 'AZ',
        scenario: 'airside',
        sourceUrl: TRANSIT_SOURCES.az,
        adminNote:
          'Needs admin input: AZAL connects Central Asia to Europe via GYD; confirm the airside transit rule (migration.gov.az, evisa.gov.az information page — not the application form).',
      }),
    );
  return out;
}

export const transitRuleDrafts: readonly TransitRuleDraft[] = build();

const fingerprint = (r: TransitRuleDraft) =>
  createHash('sha256').update(JSON.stringify(r)).digest('hex');

/**
 * Creates missing drafts; upgrades a draft only while it is untouched (still the seed verifier
 * and its stored fingerprint set — any admin save clears it). Never publishes.
 */
export async function seedTransitRuleDrafts(prisma: PrismaClient) {
  let created = 0;
  let updated = 0;
  for (const r of transitRuleDrafts) {
    const existing = await prisma.transitRule.findFirst({
      where: {
        passportCountryCode: r.passportCountryCode,
        placeKind: r.placeKind,
        areaCode: r.areaCode,
        countryCode: r.countryCode,
        airportCode: r.airportCode,
        scenario: r.scenario,
        validFrom: null,
      },
    });
    const seedHash = fingerprint(r);
    if (!existing) {
      if (!(await prisma.country.findUnique({ where: { code: r.passportCountryCode } }))) continue;
      await prisma.transitRule.create({ data: { ...r, seedHash } });
      created++;
    } else if (
      existing.seedHash &&
      existing.seedHash !== seedHash &&
      existing.verifiedBy === TRANSIT_SEED_VERIFIER
    ) {
      await prisma.transitRule.update({ where: { id: existing.id }, data: { ...r, seedHash } });
      updated++;
    }
  }
  return { created, updated };
}

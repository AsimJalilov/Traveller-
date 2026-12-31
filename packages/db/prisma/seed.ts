import { createPrismaClient } from '../src/client';
import { Prisma } from '../src/generated/prisma/client';
import {
  SEED_SOURCE_URL,
  SEED_VERIFIED_AT,
  SEED_VERIFIED_BY,
  azPassportRules,
  countries,
  guides,
  azPassportChecklists,
} from '../src/fixtures/seed-data';
import { insuranceRequirementDrafts } from '../src/fixtures/insurance-requirements';
import { AIRPORT_SEED } from '@travelapp/core';
import { seedAirports } from '../src/repositories/airports';
import { passportRuleDrafts, seedPassportRuleDrafts } from '../src/fixtures/passport-rules';
import { seedTransitRuleDrafts, transitRuleDrafts } from '../src/fixtures/transit-rule-drafts';
import { seedVisaGuides } from './seed-visa-guides';
import { seedAirportGuideDrafts } from './seed-airport-guide-drafts';
import { seedHolidayDrafts } from '../src/repositories/holidays';

const prisma = createPrismaClient();

async function main() {
  for (const c of countries) {
    await prisma.country.upsert({ where: { code: c.code }, create: c, update: c });
  }

  for (const r of azPassportRules) {
    const data = {
      type: r.type,
      maxStayDays: r.maxStayDays,
      sourceUrl: r.sourceUrl,
      lastVerifiedAt: r.verifiedAt,
      verifiedBy: r.verifiedBy,
      notes: null,
      evisaUrl: r.evisaUrl,
      altEntry: r.altEntry ?? Prisma.DbNull,
    };
    const existing = await prisma.visaRule.findUnique({
      where: {
        passportCountryCode_destinationCode: {
          passportCountryCode: 'AZ',
          destinationCode: r.destination,
        },
      },
    });
    // Never overwrite a record a person (admin) or the refresh job verified after this data.
    if (existing && existing.lastVerifiedAt > r.verifiedAt && existing.verifiedBy !== r.verifiedBy)
      continue;
    await prisma.visaRule.upsert({
      where: {
        passportCountryCode_destinationCode: {
          passportCountryCode: 'AZ',
          destinationCode: r.destination,
        },
      },
      create: { passportCountryCode: 'AZ', destinationCode: r.destination, ...data },
      update: data,
    });
  }

  for (const g of guides) {
    const currency = countries.find((c) => c.code === g.countryCode)?.currency ?? 'USD';
    const data = {
      ...g,
      currency,
      sourceUrl: SEED_SOURCE_URL,
      lastVerifiedAt: SEED_VERIFIED_AT,
      verifiedBy: SEED_VERIFIED_BY,
    };
    await prisma.countryGuide.upsert({
      where: { countryCode: g.countryCode },
      create: data,
      update: data,
    });
  }

  // Checklists: created only when missing, so admin edits and users' ticks are never overwritten.
  for (const c of azPassportChecklists) {
    const where = {
      passportCountryCode_destinationCode_visaKind: {
        passportCountryCode: 'AZ',
        destinationCode: c.destination,
        visaKind: 'tourist',
      },
    };
    if (await prisma.visaChecklist.findUnique({ where })) continue;
    await prisma.visaChecklist.create({
      data: {
        passportCountryCode: 'AZ',
        destinationCode: c.destination,
        intro: c.intro,
        sourceUrl: c.sourceUrl,
        appointmentUrl: c.appointmentUrl,
        appointmentProvider: c.appointmentProvider,
        waitlistInfo: c.waitlistInfo ?? undefined,
        lastVerifiedAt: SEED_VERIFIED_AT,
        verifiedBy: SEED_VERIFIED_BY,
        items: {
          create: c.items.map((it, order) => ({
            order,
            label: it.label,
            description: it.description ?? undefined,
            required: it.required,
          })),
        },
      },
    });
  }

  // Insurance requirement drafts: created only when missing (admins verify and edit them).
  for (const r of insuranceRequirementDrafts) {
    const where = { destinationCode: r.destinationCode };
    if (await prisma.insuranceRequirement.findUnique({ where })) continue;
    if (!(await prisma.country.findUnique({ where: { code: r.destinationCode } }))) continue;
    await prisma.insuranceRequirement.create({ data: r });
  }

  // Passport-validity drafts (AZ passport): created only when missing, hidden until verified.
  const passportDrafts = await seedPassportRuleDrafts(prisma);
  console.log(`Passport rules: ${passportDrafts} of ${passportRuleDrafts.length} drafts created.`);

  // Tranzit qaydaları: hidden drafts (proposals from official pages); never published by the seed.
  const transit = await seedTransitRuleDrafts(prisma);
  console.log(
    `Transit rules: ${transit.created} drafts created, ${transit.updated} untouched drafts updated (${transitRuleDrafts.length} in the seed).`,
  );

  const guideSeed = await seedVisaGuides(prisma);

  // Airport guide: owner's 9 + AZAL candidates, hidden drafts with names only (missing ones only).
  const airportsCreated = await seedAirports(prisma);
  console.log(`Airports: ${airportsCreated} of ${AIRPORT_SEED.length} drafts created.`);
  // Airport guide content drafts from official pages (never published, never over admin edits).
  const airportDrafts = await seedAirportGuideDrafts(prisma);
  console.log(
    `Airport guide drafts: written ${airportDrafts.written}, admin notes ${airportDrafts.notesWritten}, unchanged ${airportDrafts.unchanged}, kept admin edits ${airportDrafts.kept}, source hosts added ${airportDrafts.hostsAdded}.`,
  );

  // Bayram təqvimi: 2027 drafts from official pages (hidden; an admin verifies and publishes).
  const holidays = await seedHolidayDrafts(prisma);
  console.log(`Holiday periods: ${holidays.created} drafts created, ${holidays.kept} kept.`);

  console.log(
    `Visa guide: ${guideSeed.groupMembers} Schengen members, ${guideSeed.guides} guides, ${guideSeed.forms} forms (drafts; official-source drafts written ${guideSeed.drafts.guidesWritten + guideSeed.drafts.formsWritten}, unchanged ${guideSeed.drafts.guidesUnchanged + guideSeed.drafts.formsUnchanged}, kept admin edits ${guideSeed.drafts.guidesKept + guideSeed.drafts.formsKept}, national source hosts added ${guideSeed.drafts.hostsAdded})${guideSeed.devSample ? ', dev sample published' : ''}`,
  );
  console.log(
    `Seeded ${countries.length} countries, ${azPassportRules.length} visa rules (AZ passport), ${guides.length} guides, ${azPassportChecklists.length} checklists, ${insuranceRequirementDrafts.length} insurance requirement drafts.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

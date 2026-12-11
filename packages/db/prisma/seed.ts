import { createPrismaClient } from '../src/client';
import {
  SEED_SOURCE_URL,
  SEED_VERIFIED_AT,
  SEED_VERIFIED_BY,
  azPassportRules,
  countries,
  guides,
} from '../src/fixtures/seed-data';

const prisma = createPrismaClient();

async function main() {
  for (const c of countries) {
    await prisma.country.upsert({ where: { code: c.code }, create: c, update: c });
  }

  for (const r of azPassportRules) {
    const data = {
      type: r.type,
      maxStayDays: r.maxStayDays,
      sourceUrl: SEED_SOURCE_URL,
      lastVerifiedAt: SEED_VERIFIED_AT,
      verifiedBy: SEED_VERIFIED_BY,
      // Sample data is flagged via its old verification date; notes stay empty (they are shown to users).
      notes: null,
      evisaUrl: null,
    };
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

  console.log(
    `Seeded ${countries.length} countries, ${azPassportRules.length} visa rules (AZ passport), ${guides.length} guides.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

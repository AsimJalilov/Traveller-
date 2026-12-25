import { asFormSnapshot, asGuideSnapshot } from '@travelapp/core';
import { Prisma, type PrismaClient } from '../src/generated/prisma/client';
import {
  DEV_SAMPLE_DESTINATION,
  GUIDE_SEED_VERIFIED_AT,
  SCHENGEN_GROUP,
  devSampleCountry,
  devSampleForm,
  devSampleShared,
  formSkeletons,
  guideSkeletons,
  skeletonFormField,
  skeletonGuideRows,
} from '../src/fixtures/visa-guides';
import { GUIDE_SEED_VERIFIER } from '@travelapp/core';
import { seedGuideDrafts } from './seed-visa-guide-drafts';

const json = (v: unknown) => v as Prisma.InputJsonValue;

/** The dev-only illustrative sample is written only on request and never in production. */
export const wantsDevSample = (env: NodeJS.ProcessEnv = process.env) =>
  env.GUIDE_DEV_SAMPLE === '1' && env.NODE_ENV !== 'production';

/**
 * Visa application guide seed: the SCHENGEN group (29 members) and DRAFT skeletons for the
 * shared Schengen guide, the 29 states, US and GB, plus the three form guides. Created only when
 * missing, so admin edits are never overwritten. Nothing is published, except the clearly marked
 * illustrative sample with GUIDE_DEV_SAMPLE=1 outside production; without it any illustrative
 * snapshot is removed again. Untouched skeletons then get the official-source DRAFT content
 * (`seedGuideDrafts`), still unpublished.
 */
export async function seedVisaGuides(prisma: PrismaClient, env: NodeJS.ProcessEnv = process.env) {
  const { members, ...group } = SCHENGEN_GROUP;
  await prisma.countryGroup.upsert({
    where: { code: group.code },
    create: { ...group, name: json(group.name) },
    update: {},
  });
  for (const countryCode of members) {
    if (!(await prisma.country.findUnique({ where: { code: countryCode } }))) continue;
    await prisma.countryGroupMember.upsert({
      where: { groupCode_countryCode: { groupCode: group.code, countryCode } },
      create: { groupCode: group.code, countryCode },
      update: {},
    });
  }

  const formIds = new Map<string, string>();
  for (const f of formSkeletons) {
    const existing = await prisma.visaFormGuide.findUnique({ where: { code: f.code } });
    const row =
      existing ??
      (await prisma.visaFormGuide.create({
        data: {
          code: f.code,
          name: json(f.name),
          sourceUrl: f.sourceUrl,
          lastVerifiedAt: GUIDE_SEED_VERIFIED_AT,
          verifiedBy: GUIDE_SEED_VERIFIER,
          fields: {
            create: [
              {
                order: 0,
                ...skeletonFormField,
                section: json(skeletonFormField.section),
                meaning: json(skeletonFormField.meaning),
                whatToWrite: json(skeletonFormField.whatToWrite),
                tip: json(skeletonFormField.tip),
              },
            ],
          },
        },
      }));
    formIds.set(f.code, row.id);
  }

  let guides = 0;
  for (const g of guideSkeletons) {
    const where = { passportCountryCode: 'AZ', visaKind: 'tourist', ...g.target };
    if ('destinationCode' in g.target) {
      if (!(await prisma.country.findUnique({ where: { code: g.target.destinationCode } })))
        continue;
    }
    guides++;
    if (await prisma.visaGuide.findFirst({ where })) continue;
    await prisma.visaGuide.create({
      data: {
        ...where,
        formGuideId: g.formCode ? (formIds.get(g.formCode) ?? null) : null,
        intro: json(skeletonGuideRows.intro),
        sourceUrl: g.sourceUrl,
        lastVerifiedAt: GUIDE_SEED_VERIFIED_AT,
        verifiedBy: GUIDE_SEED_VERIFIER,
        steps: {
          create: skeletonGuideRows.steps.map((s, order) => ({
            order,
            title: json(s.title),
            text: json(s.text),
            officialUrl: s.officialUrl,
          })),
        },
        mistakes: {
          create: skeletonGuideRows.mistakes.map((m, order) => ({
            order,
            wrong: json(m.wrong),
            right: json(m.right),
          })),
        },
        fees: {
          create: skeletonGuideRows.fees.map((f, order) => ({
            order,
            category: json(f.category),
            amountCents: f.amountCents,
            currency: f.currency,
            processingText: json(f.processingText),
          })),
        },
      },
    });
  }

  // Official-source drafts over untouched skeletons (never published, never over admin edits).
  const drafts = await seedGuideDrafts(prisma);

  const devSample = wantsDevSample(env);
  const sharedWhere = { passportCountryCode: 'AZ', visaKind: 'tourist', groupCode: 'SCHENGEN' };
  const countryWhere = {
    passportCountryCode: 'AZ',
    visaKind: 'tourist',
    destinationCode: DEV_SAMPLE_DESTINATION,
  };
  const setSample = async (
    where: typeof sharedWhere | typeof countryWhere,
    snapshot: typeof devSampleShared,
  ) => {
    const row = await prisma.visaGuide.findFirst({ where });
    if (!row) return;
    const current = asGuideSnapshot(row.published);
    if (devSample && !current)
      await prisma.visaGuide.update({ where: { id: row.id }, data: { published: json(snapshot) } });
    if (!devSample && current?.illustrative)
      await prisma.visaGuide.update({ where: { id: row.id }, data: { published: Prisma.DbNull } });
  };
  await setSample(sharedWhere, devSampleShared);
  await setSample(countryWhere, devSampleCountry);
  const form = await prisma.visaFormGuide.findUnique({ where: { code: 'schengen_c' } });
  if (form) {
    const current = asFormSnapshot(form.published);
    if (devSample && !current)
      await prisma.visaFormGuide.update({
        where: { id: form.id },
        data: { published: json(devSampleForm) },
      });
    if (!devSample && current?.illustrative)
      await prisma.visaFormGuide.update({
        where: { id: form.id },
        data: { published: Prisma.DbNull },
      });
  }

  return {
    groupMembers: await prisma.countryGroupMember.count({ where: { groupCode: group.code } }),
    guides,
    forms: formIds.size,
    drafts,
    devSample,
  };
}

import 'server-only';
import { cache } from 'react';
import {
  flagEmoji,
  checkCountry,
  checkTrip,
  passportOverview,
  passportToday,
  type CountryPassportCheck,
  type TripPassportCheck,
} from '@travelapp/core';
import { SCHENGEN_STATES, getPrisma, passportRepo, type PublicPassportRule } from '@travelapp/db';
import { regionName, type Locale } from '@travelapp/i18n';
import type { AppUser } from '@/lib/auth/session';

/** Verified rules for one passport, once per request. */
const verifiedRules = cache((passportCountryCode: string) =>
  passportRepo.rulesFor(getPrisma(), passportCountryCode),
);

export interface PassportContext {
  signedIn: boolean;
  countryCode: string;
  /** Decrypted YYYY-MM-DD (owner only), or null. */
  expiresOn: string | null;
  remindExpiry: boolean;
  today: string;
  rules: PublicPassportRule[];
  rule(destinationCode: string): PublicPassportRule | null;
  countryCheck(destinationCode: string): CountryPassportCheck;
  tripCheck(trip: {
    destinationCode: string;
    startDate: Date | string;
    endDate: Date | string;
  }): TripPassportCheck;
  overview(): ReturnType<typeof passportOverview<PublicPassportRule>>;
}

const isoDay = (d: Date | string) =>
  typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);

/**
 * The viewer's passport check: the primary passport (visitors: AZ, no date) + verified rules.
 * Countries without a verified rule never come out "ok".
 */
export async function viewerPassportCheck(
  user: Pick<AppUser, 'passports'> | null,
  now: Date = new Date(),
): Promise<PassportContext> {
  const p = user?.passports[0] ?? null;
  const countryCode = p?.countryCode ?? 'AZ';
  const expiresOn = user ? passportRepo.passportExpiryOf(p) : null;
  const today = passportToday(now);
  const rules = await verifiedRules(countryCode);
  const byDest = new Map(rules.map((r) => [r.destinationCode, r]));
  const rule = (code: string) => byDest.get(code.toUpperCase()) ?? null;
  return {
    signedIn: !!user,
    countryCode,
    expiresOn,
    remindExpiry: p?.remindExpiry ?? true,
    today,
    rules,
    rule,
    countryCheck: (code) => checkCountry({ expiresOn, rule: rule(code), today }),
    tripCheck: (t) =>
      checkTrip({
        expiresOn,
        rule: rule(t.destinationCode),
        start: isoDay(t.startDate),
        end: isoDay(t.endDate),
        today,
      }),
    overview: () => passportOverview(expiresOn, rules, today),
  };
}

/** Public rule JSON (API): never verification data. */
export const publicRule = (r: PublicPassportRule | null) =>
  r
    ? {
        basis: r.basis,
        extraMonths: r.extraMonths,
        blankPages: r.blankPages,
        idCardAccepted: r.idCardAccepted,
        sourceUrl: r.sourceUrl,
      }
    : null;

/** Trip check JSON for /api/v1/trips. */
export const tripCheckJson = (c: TripPassportCheck) => ({
  status: c.status,
  requiredUntil: c.requiredUntil ?? null,
  idCardOk: c.idCardOk ?? false,
  marginDays: c.marginDays ?? null,
});

export interface PassportListRow {
  code: string;
  slug: string | null;
  name: string;
  flag: string;
  basis: 'arrival' | 'departure';
  extraMonths: number;
  latestDay: string;
  idCardAccepted: boolean;
  schengen: boolean;
}

/** Pasportum (web page + `GET /api/v1/passport-check`): blocked / soon rows and coverage. */
export async function passportPageData(pv: PassportContext, locale: Locale) {
  const o = pv.overview();
  const codes = [...o.blocked, ...o.soon].map((x) => x.rule.destinationCode);
  const db = getPrisma();
  const [countries, destinations] = await Promise.all([
    codes.length
      ? db.country.findMany({ where: { code: { in: codes } }, select: { code: true, slug: true } })
      : Promise.resolve([]),
    db.visaRule.count({ where: { passportCountryCode: pv.countryCode } }),
  ]);
  const slugs = new Map(countries.map((c) => [c.code, c.slug]));
  const row = (x: { rule: PublicPassportRule; latestDay: string }): PassportListRow => ({
    code: x.rule.destinationCode,
    slug: slugs.get(x.rule.destinationCode) ?? null,
    name: regionName(locale, x.rule.destinationCode),
    flag: flagEmoji(x.rule.destinationCode),
    basis: x.rule.basis,
    extraMonths: x.rule.extraMonths,
    latestDay: x.latestDay,
    idCardAccepted: x.rule.idCardAccepted,
    schengen: (SCHENGEN_STATES as readonly string[]).includes(x.rule.destinationCode),
  });
  const ruleCount = pv.rules.length;
  return {
    expiresOn: pv.expiresOn,
    countryCode: pv.countryCode,
    remindExpiry: pv.remindExpiry,
    status: o.status,
    monthsLeft: o.monthsLeft,
    blocked: o.blocked.map(row),
    soon: o.soon.map(row),
    ruleCount,
    noRuleCount: Math.max(0, destinations - ruleCount),
  };
}

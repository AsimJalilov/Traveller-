import { describe, expect, it } from 'vitest';
import { VISA_TYPES, isValidSourceUrl, needsReview } from '@travelapp/core';
import {
  SEED_SOURCE_URL,
  SEED_VERIFIED_AT,
  azPassportRules,
  countries,
  guides,
} from '../src/fixtures/seed-data';

const codes = new Set(countries.map((c) => c.code));

describe('seed data integrity', () => {
  it('has unique country codes, iso3 and slugs', () => {
    expect(codes.size).toBe(countries.length);
    expect(new Set(countries.map((c) => c.iso3)).size).toBe(countries.length);
    expect(new Set(countries.map((c) => c.slug)).size).toBe(countries.length);
  });

  it('uses URL-safe slugs', () => {
    for (const c of countries) expect(c.slug).toMatch(/^[a-z0-9-]+$/);
  });

  it('references only known destinations with valid visa types', () => {
    for (const r of azPassportRules) {
      expect(codes.has(r.destination)).toBe(true);
      expect(VISA_TYPES).toContain(r.type);
    }
  });

  it('has guides for known countries, with tips in all 4 locales', () => {
    for (const g of guides) {
      expect(codes.has(g.countryCode)).toBe(true);
      for (const l of ['az', 'en', 'ru', 'tr'] as const)
        expect(g.tips[l].length).toBeGreaterThan(0);
    }
  });

  it('marks sample data as needing review and uses a valid source URL', () => {
    expect(needsReview(SEED_VERIFIED_AT)).toBe(true);
    expect(isValidSourceUrl(SEED_SOURCE_URL)).toBe(true);
  });
});
